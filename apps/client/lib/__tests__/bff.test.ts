import { NextResponse } from "next/server";
import { describe, expect, it } from "vitest";
import {
  ACCESS_COOKIE_NAME,
  attachAuthCookies,
  clearAuthCookies,
  forwardAuditHeaders,
  PROXY_SECRET,
  REFRESH_COOKIE_NAME,
} from "../bff";

describe("BFF helpers", () => {
  it("attaches and clears auth cookies", () => {
    const res = NextResponse.json({ ok: true });
    attachAuthCookies(res, {
      accessToken: "at-123",
      refreshToken: "rt-456",
      expiresInSeconds: 600,
      userId: "u1",
      tenantId: "t1",
      tenantName: "Acme",
      tenantSlug: "acme",
      email: "a@acme.dev",
      fullName: "Alice",
      permissions: ["PART:READ"],
    });

    expect(res.cookies.get(ACCESS_COOKIE_NAME)?.value).toBe("at-123");
    expect(res.cookies.get(ACCESS_COOKIE_NAME)?.sameSite).toBe("lax");
    expect(res.cookies.get(REFRESH_COOKIE_NAME)?.value).toBe("rt-456");
    expect(res.cookies.get(REFRESH_COOKIE_NAME)?.sameSite).toBe("lax");

    clearAuthCookies(res);
    expect(res.cookies.get(ACCESS_COOKIE_NAME)?.value).toBe("");
    expect(res.cookies.get(REFRESH_COOKIE_NAME)?.value).toBe("");
  });

  it("forwards proxy secret, user-agent, request-id, and client IP", () => {
    const req = new Request("http://localhost:3000/api/v1/parts", {
      headers: {
        "user-agent": "VitestBrowser/1.0",
        "x-request-id": "req-abc",
        "x-forwarded-for": "203.0.113.9, 10.0.0.1",
      },
    });
    const out = new Headers();
    forwardAuditHeaders(req, out);

    expect(out.get("X-Proxy-Secret")).toBe(PROXY_SECRET);
    expect(out.get("User-Agent")).toBe("VitestBrowser/1.0");
    expect(out.get("X-Request-Id")).toBe("req-abc");
    expect(out.get("X-Forwarded-For")).toBe("203.0.113.9");
  });

  it("falls back to x-real-ip or 127.0.0.1 and generates X-Request-Id when missing", () => {
    const req = new Request("http://localhost:3000/api/v1/parts", {
      headers: { "x-real-ip": "198.51.100.2" },
    });
    const out = new Headers();
    forwardAuditHeaders(req, out);

    expect(out.get("X-Forwarded-For")).toBe("198.51.100.2");
    expect(out.get("X-Request-Id")).toBeTruthy();
  });
});
