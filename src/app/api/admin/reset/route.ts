import { NextResponse } from "next/server";
import { resetBallots } from "@/lib/store";

// Admin only. This is deliberately not a frontend tool, so no agent can reach it.
export async function POST(request: Request) {
  const token = process.env.ADMIN_TOKEN;
  if (!token || request.headers.get("x-admin-token") !== token) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await resetBallots();
  return NextResponse.json({ ok: true });
}
