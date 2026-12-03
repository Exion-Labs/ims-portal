import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "../index";

describe("apiFetch", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("performs GET requests and parses JSON responses", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "123", name: "Widget" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await apiFetch<{ id: string; name: string }>("/api/v1/parts/123");

    expect(result).toEqual({ id: "123", name: "Widget" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect(init.credentials).toBe("same-origin");
    expect((init.headers as Headers).has("Idempotency-Key")).toBe(false);
  });

  it("sets Content-Type and auto-generates Idempotency-Key on POST/PATCH", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), { status: 200 })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await apiFetch("/api/v1/orders", {
      method: "POST",
      body: JSON.stringify({ ref: "SO-1" }),
    });

    const [, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("Idempotency-Key")).toBeTruthy();
  });

  it("preserves explicit idempotencyKey and skips Content-Type for FormData", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const formData = new FormData();
    formData.append("file", new Blob(["hello"]), "test.txt");

    const res = await apiFetch("/api/v1/upload", {
      method: "POST",
      body: formData,
      idempotencyKey: "custom-key",
    });

    expect(res).toBeUndefined();
    const [, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;
    expect(headers.has("Content-Type")).toBe(false);
    expect(headers.has("Idempotency-Key")).toBe(false);
  });

  it("deduplicates concurrent 401 refresh calls and retries original requests", async () => {
    let callCount = 0;
    let refreshCount = 0;

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/auth/refresh") {
        refreshCount += 1;
        return Promise.resolve(new Response(null, { status: 200 }));
      }
      callCount += 1;
      if (callCount <= 2) {
        return Promise.resolve(new Response(null, { status: 401 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ ok: true, url }), { status: 200 })
      );
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const [a, b] = await Promise.all([
      apiFetch<{ ok: boolean }>("/api/v1/a"),
      apiFetch<{ ok: boolean }>("/api/v1/b"),
    ]);

    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);
    expect(refreshCount).toBe(1);
    expect(callCount).toBe(4);
  });

  it("throws ApiError with structured fields when response fails", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: "VALIDATION_ERROR",
          message: "Invalid input",
          feature: "SALES",
          fields: { quantity: "Must be > 0" },
        }),
        { status: 400, statusText: "Bad Request" }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await expect(apiFetch("/api/v1/sales-orders")).rejects.toMatchObject({
      name: "Error",
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Invalid input",
      feature: "SALES",
      fields: { quantity: "Must be > 0" },
    });
  });

  it("falls back to HTTP status when error body is not JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("Internal Error", { status: 502, statusText: "Bad Gateway" })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    let caught: unknown;
    try {
      await apiFetch("/api/v1/health");
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(502);
    expect((caught as ApiError).code).toBe("HTTP_502");
    expect((caught as ApiError).message).toBe("Bad Gateway");
  });
});
