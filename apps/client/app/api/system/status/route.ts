import { NextResponse } from "next/server";
import { BACKEND_URL } from "@/lib/bff";

export const dynamic = "force-dynamic";

/** Public maintenance status. It is forwarded without the session, so an expired token cannot block it. */
export async function GET() {
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/v1/system/status`, { cache: "no-store" });
    if (upstream.ok) {
      return NextResponse.json(await upstream.json(), { headers: { "Cache-Control": "no-store" } });
    }
  } catch {
    // The backend is restarting or unreachable.
  }
  return NextResponse.json(
    { code: "BAD_GATEWAY", message: "Upstream service is unavailable" },
    { status: 502 }
  );
}
