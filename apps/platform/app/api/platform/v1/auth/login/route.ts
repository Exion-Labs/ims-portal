import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:8080";
const PROXY_SECRET = process.env.IMS_PROXY_SECRET ?? "ims-dev-bff-proxy-secret-2026";

export async function POST(req: NextRequest) {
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
      { code: "VALIDATION_ERROR", message: "Email and password are required" },
      { status: 400 }
    );
  }

  let res: Response;
  try {
    res = await fetch(`${BACKEND_URL}/api/platform/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Proxy-Secret": PROXY_SECRET,
      },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return NextResponse.json(
      { code: "BAD_GATEWAY", message: "Platform service is unavailable" },
      { status: 502 }
    );
  }

  const text = await res.text();
  if (!res.ok) {
    return new NextResponse(text || JSON.stringify({ message: "Login failed" }), {
      status: res.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  let data: { accessToken?: string; user?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    return NextResponse.json(
      { code: "BAD_GATEWAY", message: "Invalid response from platform service" },
      { status: 502 }
    );
  }

  if (!data.accessToken) {
    return NextResponse.json(
      { code: "BAD_GATEWAY", message: "Missing access token in platform response" },
      { status: 502 }
    );
  }

  const cookieStore = await cookies();
  cookieStore.set("ims_platform_token", data.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 3600,
  });
  return NextResponse.json({ user: data.user });
}
