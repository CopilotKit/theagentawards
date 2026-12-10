import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { getVoterStats } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Who voted and how. Like the standings, only the admin or a script with the admin token can read it. */
export async function GET(request: Request) {
  const token = process.env.ADMIN_TOKEN;
  const hasToken = Boolean(token) && request.headers.get("x-admin-token") === token;
  if (!hasToken && !(await isAdmin())) {
    return NextResponse.json({ error: "Sign in at /admin" }, { status: 401 });
  }
  return NextResponse.json(await getVoterStats());
}
