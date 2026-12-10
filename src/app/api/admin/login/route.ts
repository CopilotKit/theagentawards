import { NextResponse } from "next/server";
import { passwordMatches, signIn } from "@/lib/admin";

// A wrong password costs a second, and one address gets ten tries a minute.
const tries = new Map<string, { count: number; since: number }>();

export async function POST(request: Request) {
  const address = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
  const now = Date.now();
  const record = tries.get(address);
  const recent = record && now - record.since < 60_000 ? record : { count: 0, since: now };
  if (recent.count >= 10) {
    return NextResponse.json({ error: "Too many tries. Wait a minute" }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { password?: unknown } | null;
  if (typeof body?.password === "string" && passwordMatches(body.password)) {
    tries.delete(address);
    await signIn();
    return NextResponse.json({ ok: true });
  }

  tries.set(address, { count: recent.count + 1, since: recent.since });
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return NextResponse.json({ error: "Wrong password" }, { status: 401 });
}
