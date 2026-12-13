import { NextRequest, NextResponse } from "next/server";
import {
  attachAuthCookies,
  clearAuthCookies,
  REFRESH_COOKIE_NAME,
  refreshTokensWithBackend,
} from "@/lib/bff";

export async function POST(req: NextRequest) {
  const refreshToken = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
  if (!refreshToken) {
    const res = NextResponse.json(
      { code: "NO_REFRESH_COOKIE", message: "No active session refresh token" },
      { status: 401 }
    );
    return clearAuthCookies(res);
  }

  const result = await refreshTokensWithBackend(req, refreshToken);
  if (!result.ok) {
    const res = NextResponse.json(result.data, { status: result.status });
    if (result.status === 401 || result.status === 403) {
      return clearAuthCookies(res);
    }
    return res;
  }

  const { tokens } = result;
  const response = NextResponse.json({
    userId: tokens.userId,
    tenantId: tokens.tenantId,
    email: tokens.email,
  });

  return attachAuthCookies(response, tokens);
}
