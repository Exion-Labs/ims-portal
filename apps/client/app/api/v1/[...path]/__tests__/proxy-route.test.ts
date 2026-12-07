import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from "@/lib/bff";
import { GET, POST } from "../route";

describe("client API v1 proxy route", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("rejects cross-origin and invalid-origin mutating requests", async () => {
    const crossOrigin = new NextRequest("http://localhost:3000/api/v1/parts", {
      method: "POST",
      headers: { origin: "https://attacker.test", host: "localhost:3000" },
    });
    expect((await POST(crossOrigin, { params: Promise.resolve({ path: ["parts"] }) })).status).toBe(403);

    const invalidOrigin = new NextRequest("http://localhost:3000/api/v1/parts", {
      method: "POST",
      headers: { origin: "not-a-valid-url", host: "localhost:3000" },
    });
    expect((await POST(invalidOrigin, { params: Promise.resolve({ path: ["parts"] }) })).status).toBe(403);
  });

  it("forwards query params, cookies as Bearer token, and upstream headers on GET", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ content: [] }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          ETag: '"v1"',
        },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req = new NextRequest("http://localhost:3000/api/v1/sales-orders?page=0&size=25", {
      method: "GET",
      headers: {
        cookie: `${ACCESS_COOKIE_NAME}=jwt-token`,
        accept: "application/json",
      },
    });

    const res = await GET(req, { params: Promise.resolve({ path: ["sales-orders"] }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("etag")).toBe('"v1"');

    const [targetUrl, init] = fetchMock.mock.calls[0];
    expect(targetUrl).toContain("/api/v1/sales-orders?page=0&size=25");
    expect((init.headers as Headers).get("Authorization")).toBe("Bearer jwt-token");
  });

  it("forwards body, Idempotency-Key, and preserves 204 No Content", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 204,
        headers: { "idempotent-replayed": "true" },
      })
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req = new NextRequest("http://localhost:3000/api/v1/parts/1/archive", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        host: "localhost:3000",
        "content-type": "application/json",
        "idempotency-key": "idem-123",
        "if-match": '"1"',
      },
      body: JSON.stringify({ reason: "obsolete" }),
    });

    const res = await POST(req, { params: Promise.resolve({ path: ["parts", "1", "archive"] }) });
    expect(res.status).toBe(204);
    expect(res.headers.get("idempotent-replayed")).toBe("true");
    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Headers).get("Idempotency-Key")).toBe("idem-123");
    expect((init.headers as Headers).get("If-Match")).toBe('"1"');
  });

  it("refreshes expired/missing access cookie using refresh cookie and attaches rotated cookies", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            accessToken: "new-at",
            refreshToken: "new-rt",
            expiresInSeconds: 1800,
            userId: "u-1",
            tenantId: "t-1",
            tenantName: "Acme",
            tenantSlug: "acme",
            email: "a@acme.dev",
            fullName: "Alice",
            permissions: [],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req = new NextRequest("http://localhost:3000/api/v1/parts/export?format=csv", {
      method: "GET",
      headers: {
        cookie: `${REFRESH_COOKIE_NAME}=old-rt`,
      },
    });

    const res = await GET(req, { params: Promise.resolve({ path: ["parts", "export"] }) });
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/v1/auth/refresh");
    expect((fetchMock.mock.calls[1][1].headers as Headers).get("Authorization")).toBe("Bearer new-at");
    expect(res.cookies.get(ACCESS_COOKIE_NAME)?.value).toBe("new-at");
    expect(res.cookies.get(REFRESH_COOKIE_NAME)?.value).toBe("new-rt");
  });
});
