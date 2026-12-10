import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Picks } from "@/lib/categories";
import { PicksSchema } from "@/lib/schema";
import { getBallot, saveBallot } from "@/lib/store";

const COOKIE = "voter";

const BallotInput = z.object({
  picks: PicksSchema,
  via: z.enum(["human", "agent"]),
});

export async function GET() {
  const voterId = (await cookies()).get(COOKIE)?.value;
  return NextResponse.json({ ballot: voterId ? ((await getBallot(voterId)) ?? null) : null });
}

export async function POST(request: Request) {
  const parsed = BallotInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid ballot", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  // The voter id lives in an httpOnly cookie, so one browser holds one ballot
  // whether a person or an agent submits it.
  const jar = await cookies();
  let voterId = jar.get(COOKIE)?.value;
  if (!voterId) {
    voterId = crypto.randomUUID();
    jar.set(COOKIE, voterId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
  }

  const replaced = Boolean(await getBallot(voterId));
  const ballot = await saveBallot(voterId, parsed.data.picks as Picks, parsed.data.via);
  return NextResponse.json({ ballot, replaced });
}
