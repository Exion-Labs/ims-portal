export * from "./types";
export * from "./finance";

/** Dispatched on the window when the backend rejects a request because of maintenance. */
export const MAINTENANCE_EVENT = "ims:maintenance";

type RefreshOutcome = "ok" | "unauthorized" | "error";

let refreshPromise: Promise<RefreshOutcome> | null = null;
let lastRefreshedAt = 0;
const RECENT_REFRESH_MS = 5_000;

if (typeof BroadcastChannel !== "undefined") {
  try {
    const channel = new BroadcastChannel("ims-auth");
    channel.addEventListener("message", (event) => {
      if (event.data?.type === "refreshed" && typeof event.data.at === "number") {
        lastRefreshedAt = Math.max(lastRefreshedAt, event.data.at);
      } else if (event.data?.type === "signed-out") {
        lastRefreshedAt = 0;
      }
    });
  } catch {
    // ignore restricted environments
  }
}

async function performRefresh(): Promise<RefreshOutcome> {
  if (Date.now() - lastRefreshedAt < RECENT_REFRESH_MS) {
    return "ok";
  }

  const runFetch = async (): Promise<RefreshOutcome> => {
    if (Date.now() - lastRefreshedAt < RECENT_REFRESH_MS) {
      return "ok";
    }
    try {
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "same-origin",
      });
      if (res.ok) {
        const now = Date.now();
        lastRefreshedAt = now;
        if (typeof BroadcastChannel !== "undefined") {
          try {
            const channel = new BroadcastChannel("ims-auth");
            channel.postMessage({ type: "refreshed", at: now });
            channel.close();
          } catch {
            // ignore
          }
        }
        return "ok";
      }
      return res.status === 401 || res.status === 403 ? "unauthorized" : "error";
    } catch {
      return "error";
    }
  };

  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request("ims-auth-refresh", runFetch);
  }
  return runFetch();
}

async function tryRefreshSession(): Promise<RefreshOutcome> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/**
 * Proactively refreshes the current browser session cookies if needed.
 */
export async function refreshSession(): Promise<boolean> {
  return (await tryRefreshSession()) === "ok";
}

/**
 * Resets client-side refresh deduplication state and notifies other tabs on sign-out.
 */
export function notifyAuthSignedOut(): void {
  lastRefreshedAt = 0;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel("ims-auth");
      channel.postMessage({ type: "signed-out" });
      channel.close();
    } catch {
      // ignore restricted environments
    }
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  feature?: string;
  fields?: Record<string, string>;
  /** Figures that explain a rejection; the shape depends on the code. */
  details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    feature?: string,
    fields?: Record<string, string>,
    details?: unknown
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.feature = feature;
    this.fields = fields;
    this.details = details;
  }
}

export interface ApiFetchOptions extends RequestInit {
  /** Stable idempotency key for a logical mutation; generated automatically for POST/PATCH if omitted. */
  idempotencyKey?: string;
}

/**
 * Browser BFF API fetch client with automatic deduplicated 401 refresh & retry.
 */
export async function apiFetch<T>(path: string, init?: ApiFetchOptions): Promise<T> {
  const { idempotencyKey, ...requestInit } = init ?? {};
  const method = (requestInit.method ?? "GET").toUpperCase();
  const isMutating = method === "POST" || method === "PATCH";
  const isMultipart = typeof FormData !== "undefined" && requestInit.body instanceof FormData;

  const headers = new Headers(requestInit.headers);
  if (requestInit.body && !isMultipart && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (isMutating && !isMultipart && !headers.has("Idempotency-Key")) {
    const key =
      idempotencyKey ??
      (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : undefined);
    if (key) {
      headers.set("Idempotency-Key", key);
    }
  }

  const execute = () =>
    fetch(path, {
      ...requestInit,
      credentials: "same-origin",
      headers,
    });

  let response = await execute();

  if (response.status === 401 && !path.startsWith("/api/auth/")) {
    const outcome = await tryRefreshSession();
    if (outcome === "ok") {
      response = await execute();
    } else if (
      outcome === "unauthorized" &&
      typeof window !== "undefined" &&
      !window.location.pathname.startsWith("/login")
    ) {
      window.location.href = "/login";
    }
  }

  if (!response.ok) {
    let payload: {
      code?: string;
      message?: string;
      feature?: string;
      fields?: Record<string, string>;
      details?: unknown;
    } = {};
    try {
      payload = await response.json();
    } catch {
      // ignore non-json error body
    }
    if (payload.code === "MAINTENANCE_MODE" && typeof window !== "undefined") {
      window.dispatchEvent(new Event(MAINTENANCE_EVENT));
    }
    throw new ApiError(
      response.status,
      payload.code ?? `HTTP_${response.status}`,
      payload.message ?? response.statusText,
      payload.feature,
      payload.fields,
      payload.details
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
