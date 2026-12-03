import { NextRequest, NextResponse } from "next/server";
import { attachAuthCookies, BACKEND_URL, forwardAuditHeaders, SpringAuthTokensResponse } from "@/lib/bff";

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) {
    return NextResponse.json(
      { code: "CSRF_ORIGIN_MISMATCH", message: "Origin header mismatch" },
      { status: 403 }
    );
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_PAYLOAD", message: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password.trim()) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Email and password are required",
        fields: {
          ...(!email ? { email: "Email is required" } : {}),
          ...(!password.trim() ? { password: "Password is required" } : {}),
        },
      },
      { status: 400 }
    );
  }

  let upstream: Response;
  try {
    const headers = new Headers({ "Content-Type": "application/json" });
    forwardAuditHeaders(req, headers);
    upstream = await fetch(`${BACKEND_URL}/api/v1/auth/login`, {
      method: "POST",
      headers,
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return NextResponse.json(
      { code: "BAD_GATEWAY", message: "Authentication service is unavailable" },
      { status: 502 }
    );
  }

  const data = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    return NextResponse.json(data, { status: upstream.status });
  }

  const tokens = data as SpringAuthTokensResponse;
  const response = NextResponse.json({
    userId: tokens.userId,
    tenantId: tokens.tenantId,
    tenantName: tokens.tenantName,
    tenantSlug: tokens.tenantSlug,
    email: tokens.email,
    fullName: tokens.fullName,
    permissions: tokens.permissions,
  });

  return attachAuthCookies(response, tokens);
}
