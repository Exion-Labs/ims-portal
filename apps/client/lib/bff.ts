import { NextResponse } from "next/server";

export const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8080";
export const PROXY_SECRET = process.env.PROXY_SECRET ?? "ims-dev-bff-proxy-secret-2026";

const IS_PROD = process.env.NODE_ENV === "production";

// Use __Host- prefix on HTTPS production; fall back to ims_ on local http://localhost
export const ACCESS_COOKIE_NAME = IS_PROD ? "__Host-ims_at" : "ims_at";
export const REFRESH_COOKIE_NAME = IS_PROD ? "__Host-ims_rt" : "ims_rt";

export interface SpringAuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  userId: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  email: string;
  fullName: string;
  permissions: string[];
}

export function attachAuthCookies(
  response: NextResponse,
  tokens: SpringAuthTokensResponse
): NextResponse {
  response.cookies.set(ACCESS_COOKIE_NAME, tokens.accessToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: tokens.expiresInSeconds,
  });

  response.cookies.set(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14, // 14 days
  });

  return response;
}

export function clearAuthCookies(response: NextResponse): NextResponse {
  response.cookies.delete(ACCESS_COOKIE_NAME);
  response.cookies.delete(REFRESH_COOKIE_NAME);
  return response;
}

export function forwardAuditHeaders(req: Request, headers: Headers): void {
  headers.set("X-Proxy-Secret", PROXY_SECRET);
  const ua = req.headers.get("user-agent");
  if (ua) {
    headers.set("User-Agent", ua);
  }
  const requestId = req.headers.get("x-request-id") ?? crypto.randomUUID();
  headers.set("X-Request-Id", requestId);
  const xff = req.headers.get("x-forwarded-for");
  const realIp = req.headers.get("x-real-ip");
  const clientIp = xff ? xff.split(",")[0].trim() : (realIp ?? "127.0.0.1");
  headers.set("X-Forwarded-For", clientIp);
}

type RefreshBackendResult =
  | { ok: true; tokens: SpringAuthTokensResponse }
  | { ok: false; status: number; data: unknown };

const inflightRefreshes = new Map<string, Promise<RefreshBackendResult>>();

export async function refreshTokensWithBackend(
  req: Request,
  refreshToken: string
): Promise<RefreshBackendResult> {
  const existing = inflightRefreshes.get(refreshToken);
  if (existing) {
    return existing;
  }

  const headers = new Headers({ "Content-Type": "application/json" });
  forwardAuditHeaders(req, headers);

  const promise = (async (): Promise<RefreshBackendResult> => {
    try {
      const upstream = await fetch(`${BACKEND_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers,
        body: JSON.stringify({ refreshToken }),
      });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        return { ok: false, status: upstream.status, data };
      }
      return { ok: true, tokens: data as SpringAuthTokensResponse };
    } catch {
      return {
        ok: false,
        status: 502,
        data: { code: "BAD_GATEWAY", message: "Authentication service is unavailable" },
      };
    } finally {
      inflightRefreshes.delete(refreshToken);
    }
  })();

  inflightRefreshes.set(refreshToken, promise);
  return promise;
}
