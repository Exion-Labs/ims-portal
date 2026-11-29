import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      code: "SIGNUP_DISABLED",
      message: "Self-service tenant signup is disabled. Contact your workspace administrator.",
    },
    { status: 403 }
  );
}
