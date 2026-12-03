import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from "@/lib/bff";
import { POST as loginPost } from "../login/route";
import { POST as logoutPost } from "../logout/route";
import { POST as refreshPost } from "../refresh/route";
import { POST as registerTenantPost } from "../register-tenant/route";

describe("client auth BFF routes", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("login rejects cross-origin CSRF, invalid JSON, and empty credentials", async () => {
    const csrfReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { origin: "https://evil.test", host: "localhost:3000" },
      body: JSON.stringify({ email: "a@b.com", password: "secret" }),
    });
    const csrfRes = await loginPost(csrfReq);
    expect(csrfRes.status).toBe(403);

    const badJsonReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: "{bad",
    });
    expect((await loginPost(badJsonReq)).status).toBe(400);

    const emptyReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "", password: "   " }),
    });
    const emptyRes = await loginPost(emptyReq);
    expect(emptyRes.status).toBe(400);
    const emptyBody = await emptyRes.json();
    expect(emptyBody.fields).toEqual({
      email: "Email is required",
      password: "Password is required",
    });
  });

  it("login forwards audit headers and sets HttpOnly cookies on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: "at-1",
          refreshToken: "rt-1",
          expiresInSeconds: 600,
          userId: "u-1",
          tenantId: "t-1",
          tenantName: "Acme",
          tenantSlug: "acme",
          email: "a@acme.dev",
          fullName: "Alice",
          permissions: ["PART:READ"],
        }),
        { status: 200 }
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        host: "localhost:3000",
        "user-agent": "TestAgent",
        "x-forwarded-for": "203.0.113.5",
      },
      body: JSON.stringify({ email: " a@acme.dev ", password: "Password123!" }),
    });

    const res = await loginPost(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.email).toBe("a@acme.dev");
    expect(body.accessToken).toBeUndefined();
    expect(res.cookies.get(ACCESS_COOKIE_NAME)?.value).toBe("at-1");
    expect(res.cookies.get(REFRESH_COOKIE_NAME)?.value).toBe("rt-1");

    const [, init] = fetchMock.mock.calls[0];
    expect((init.headers as Headers).get("X-Forwarded-For")).toBe("203.0.113.5");
    expect((init.headers as Headers).get("User-Agent")).toBe("TestAgent");
  });

  it("login returns 502 when upstream is unreachable and passes through upstream errors", async () => {
    const makeReq = () =>
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "a@acme.dev", password: "pw" }),
      });

    globalThis.fetch = vi.fn().mockRejectedValue(new Error("ECONNREFUSED")) as unknown as typeof fetch;
    expect((await loginPost(makeReq())).status).toBe(502);

    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ code: "INVALID_CREDENTIALS" }), { status: 401 })) as unknown as typeof fetch;
    expect((await loginPost(makeReq())).status).toBe(401);
  });

  it("refresh handles missing cookie, upstream failure, and token rotation", async () => {
    const noCookieReq = new NextRequest("http://localhost:3000/api/auth/refresh", { method: "POST" });
    expect((await refreshPost(noCookieReq)).status).toBe(401);

    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ message: "Expired" }), { status: 401 })) as unknown as typeof fetch;
    const failReq = new NextRequest("http://localhost:3000/api/auth/refresh", {
      method: "POST",
      headers: { cookie: `${REFRESH_COOKIE_NAME}=old-rt` },
    });
    const failRes = await refreshPost(failReq);
    expect(failRes.status).toBe(401);
    expect(failRes.cookies.get(ACCESS_COOKIE_NAME)?.value).toBe("");

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          accessToken: "at-2",
          refreshToken: "rt-2",
          expiresInSeconds: 600,
          userId: "u-1",
          tenantId: "t-1",
          email: "a@acme.dev",
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;
    const okRes = await refreshPost(failReq);
    expect(okRes.status).toBe(200);
    expect(okRes.cookies.get(ACCESS_COOKIE_NAME)?.value).toBe("at-2");
    expect(okRes.cookies.get(REFRESH_COOKIE_NAME)?.value).toBe("rt-2");
  });

  it("logout calls backend when refresh cookie exists and clears cookies", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const req = new NextRequest("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { cookie: `${REFRESH_COOKIE_NAME}=rt-1` },
    });
    const res = await logoutPost(req);
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.cookies.get(REFRESH_COOKIE_NAME)?.value).toBe("");
  });

  it("register-tenant returns 403 SIGNUP_DISABLED", async () => {
    const res = await registerTenantPost();
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("SIGNUP_DISABLED");
  });
});
