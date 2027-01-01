import { NextRequest, NextResponse } from "next/server";
import {
  ACCESS_COOKIE_NAME,
  attachAuthCookies,
  BACKEND_URL,
  clearAuthCookies,
  forwardAuditHeaders,
  REFRESH_COOKIE_NAME,
  refreshTokensWithBackend,
  SpringAuthTokensResponse,
} from "@/lib/bff";

async function proxyToBackend(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  // CSRF check: reject non-GET/HEAD requests without a matching Origin header
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (origin) {
      try {
        const originUrl = new URL(origin);
        if (host && originUrl.host !== host) {
          return NextResponse.json(
            { code: "CSRF_ORIGIN_MISMATCH", message: "Cross-origin state-changing request rejected" },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { code: "INVALID_ORIGIN", message: "Invalid Origin header" },
          { status: 403 }
        );
      }
    }
  }

  const { path } = await context.params;
  const subPath = path.join("/");
  const search = req.nextUrl.search;
  const targetUrl = `${BACKEND_URL}/api/v1/${subPath}${search}`;

  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  if (contentType) {
    headers.set("Content-Type", contentType);
  }
  const accept = req.headers.get("accept");
  if (accept) {
    headers.set("Accept", accept);
  }
  const idempotencyKey = req.headers.get("idempotency-key");
  if (idempotencyKey) {
    headers.set("Idempotency-Key", idempotencyKey);
  }
  const ifMatch = req.headers.get("if-match");
  if (ifMatch) {
    headers.set("If-Match", ifMatch);
  }

  let accessToken = req.cookies.get(ACCESS_COOKIE_NAME)?.value;
  const refreshToken = req.cookies.get(REFRESH_COOKIE_NAME)?.value;
  let refreshedTokens: SpringAuthTokensResponse | null = null;
  let refreshAttempted = false;
  let clearCookiesOnResponse = false;

  if (!accessToken && refreshToken) {
    refreshAttempted = true;
    const refreshResult = await refreshTokensWithBackend(req, refreshToken);
    if (refreshResult.ok) {
      refreshedTokens = refreshResult.tokens;
      accessToken = refreshResult.tokens.accessToken;
    } else if (refreshResult.status === 401 || refreshResult.status === 403) {
      clearCookiesOnResponse = true;
    }
  }

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  forwardAuditHeaders(req, headers);

  const init: RequestInit = {
    method: req.method,
    headers,
  };

  if (req.method !== "GET" && req.method !== "HEAD") {
    const bodyBuffer = await req.arrayBuffer();
    if (bodyBuffer.byteLength > 0) {
      init.body = bodyBuffer;
    }
  }

  const badGatewayResponse = () => {
    const res = NextResponse.json(
      { code: "BAD_GATEWAY", message: "Upstream service is unavailable" },
      { status: 502 }
    );
    return refreshedTokens ? attachAuthCookies(res, refreshedTokens) : res;
  };

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, init);
  } catch {
    return badGatewayResponse();
  }

  if (upstream.status === 401 && refreshToken && !refreshAttempted) {
    refreshAttempted = true;
    const refreshResult = await refreshTokensWithBackend(req, refreshToken);
    if (refreshResult.ok) {
      refreshedTokens = refreshResult.tokens;
      headers.set("Authorization", `Bearer ${refreshResult.tokens.accessToken}`);
      try {
        upstream = await fetch(targetUrl, init);
      } catch {
        return badGatewayResponse();
      }
    } else if (refreshResult.status === 401 || refreshResult.status === 403) {
      clearCookiesOnResponse = true;
    }
  }

  const responseHeaders = new Headers();
  const upstreamContentType = upstream.headers.get("content-type");
  if (upstreamContentType) {
    responseHeaders.set("Content-Type", upstreamContentType);
  }
  const contentDisposition = upstream.headers.get("content-disposition");
  if (contentDisposition) {
    responseHeaders.set("Content-Disposition", contentDisposition);
  }
  for (const name of ["etag", "location", "idempotent-replayed", "retry-after"]) {
    const val = upstream.headers.get(name);
    if (val) {
      responseHeaders.set(name, val);
    }
  }

  if (upstream.status === 204) {
    const res = new NextResponse(null, { status: 204, headers: responseHeaders });
    return refreshedTokens ? attachAuthCookies(res, refreshedTokens) : res;
  }

  let body: ArrayBuffer;
  try {
    body = await upstream.arrayBuffer();
  } catch {
    return badGatewayResponse();
  }
  const res = new NextResponse(body, {
    status: upstream.status,
    headers: responseHeaders,
  });
  if (refreshedTokens) {
    return attachAuthCookies(res, refreshedTokens);
  }
  if (clearCookiesOnResponse && upstream.status === 401) {
    return clearAuthCookies(res);
  }
  return res;
}

export const GET = proxyToBackend;
export const POST = proxyToBackend;
export const PUT = proxyToBackend;
export const PATCH = proxyToBackend;
export const DELETE = proxyToBackend;
