import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { cookieSetMock, cookieGetMock } = vi.hoisted(() => ({
  cookieSetMock: vi.fn(),
  cookieGetMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({
    set: cookieSetMock,
    get: cookieGetMock,
  }),
}));

import { POST as platformLoginPost } from "../platform/v1/auth/login/route";
import { GET as platformProxyGet, POST as platformProxyPost, PUT as platformProxyPut } from "../platform/[...path]/route";

describe("platform BFF routes", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("validates payload and stores HttpOnly platform token cookie on login", async () => {
    const badReq = new NextRequest("http://localhost:3001/api/platform/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "", password: "" }),
    });
    expect((await platformLoginPost(badReq)).status).toBe(400);

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ accessToken: "plat-jwt", user: { email: "ops@ims.dev" } }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const okReq = new NextRequest("http://localhost:3001/api/platform/v1/auth/login", {
      method: "POST",
      headers: { "x-forwarded-for": "198.51.100.7", "user-agent": "OpsBrowser" },
      body: JSON.stringify({ email: "ops@ims.dev", password: "Secret!" }),
    });
    const res = await platformLoginPost(okReq);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ user: { email: "ops@ims.dev" } });
    expect(cookieSetMock).toHaveBeenCalledWith(
      "ims_platform_token",
      "plat-jwt",
      expect.objectContaining({ httpOnly: true, path: "/" })
    );
  });

  it("handles upstream unreachable and missing accessToken on platform login", async () => {
    const makeReq = () =>
      new NextRequest("http://localhost:3001/api/platform/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "ops@ims.dev", password: "Secret!" }),
      });
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("down")) as unknown as typeof fetch;
    expect((await platformLoginPost(makeReq())).status).toBe(502);

    globalThis.fetch = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ user: {} }), { status: 200 })) as unknown as typeof fetch;
    expect((await platformLoginPost(makeReq())).status).toBe(502);
  });

  it("proxies GET and POST requests with platform Bearer cookie and audit headers", async () => {
    cookieGetMock.mockReturnValue({ value: "plat-jwt" });
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ items: [1] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const getReq = new NextRequest("http://localhost:3001/api/platform/v1/tenants?page=0", {
      method: "GET",
      headers: { "user-agent": "OpsUI" },
    });
    const getRes = await platformProxyGet(getReq, {
      params: Promise.resolve({ path: ["v1", "tenants"] }),
    });
    expect(getRes.status).toBe(200);
    const [targetUrl, init] = fetchMock.mock.calls[0];
    expect(targetUrl).toContain("/api/platform/v1/tenants?page=0");
    expect(init.headers["Authorization"]).toBe("Bearer plat-jwt");
    expect(init.headers["User-Agent"]).toBe("OpsUI");

    const postReq = new NextRequest("http://localhost:3001/api/platform/v1/tenants", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Test" }),
    });
    await platformProxyPost(postReq, {
      params: Promise.resolve({ path: ["v1", "tenants"] }),
    });
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ name: "Test" }));
  });

  it("passes through a 204 response when a tenant feature is saved", async () => {
    cookieGetMock.mockReturnValue({ value: "plat-jwt" });
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 })) as unknown as typeof fetch;

    const res = await platformProxyPut(
      new NextRequest("http://localhost:3001/api/platform/v1/tenants/t1/features/BARCODES", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: true }),
      }),
      { params: Promise.resolve({ path: ["v1", "tenants", "t1", "features", "BARCODES"] }) }
    );
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });
});
