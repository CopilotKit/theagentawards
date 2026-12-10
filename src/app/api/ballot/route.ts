import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { Picks } from "@/lib/categories";
import { PicksSchema } from "@/lib/schema";
import { getBallot, saveBallot, type VoterMeta } from "@/lib/store";

const COOKIE = "device";
const HEADER = "x-device-id";
const DeviceId = z.string().uuid();

const BallotInput = z.object({
  picks: PicksSchema,
  via: z.enum(["human", "agent"]),
  // Optional, and never a reason to reject a ballot: a bad value is dropped.
  meta: z
    .object({
      tz: z.string().max(64).optional().catch(undefined),
      lang: z.string().max(16).optional().catch(undefined),
      seconds: z.number().int().min(0).max(86_400).optional().catch(undefined),
      width: z.number().int().min(0).max(10_000).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
});

/** The kind of device, its system and its browser, read from the user-agent. */
function describeDevice(agent: string): Pick<VoterMeta, "device" | "os" | "browser"> {
  const os = /iPhone|iPad|iPod/.test(agent)
    ? "iOS"
    : /Android/.test(agent)
      ? "Android"
      : /Mac OS X/.test(agent)
        ? "macOS"
        : /Windows/.test(agent)
          ? "Windows"
          : /Linux|CrOS/.test(agent)
            ? "Linux"
            : undefined;
  const browser = /Edg\//.test(agent)
    ? "Edge"
    : /Firefox\/|FxiOS/.test(agent)
      ? "Firefox"
      : /Chrome\/|CriOS/.test(agent)
        ? "Chrome"
        : /Safari\//.test(agent)
          ? "Safari"
          : undefined;
  const device = /iPad|Tablet/.test(agent)
    ? "tablet"
    : /Mobi|iPhone|Android/.test(agent)
      ? "phone"
      : os
        ? "computer"
        : undefined;
  return { device, os, browser };
}

/**
 * Which device is asking. The id is kept in two places on the device: an
 * httpOnly cookie, and the page's localStorage (sent as a header). Clearing
 * one does not make a new voter, because the other still names the device.
 * The cookie wins when both are present.
 */
async function deviceIdOf(request: Request): Promise<string | undefined> {
  const fromCookie = DeviceId.safeParse((await cookies()).get(COOKIE)?.value);
  if (fromCookie.success) return fromCookie.data;
  const fromHeader = DeviceId.safeParse(request.headers.get(HEADER));
  return fromHeader.success ? fromHeader.data : undefined;
}

async function remember(deviceId: string) {
  (await cookies()).set(COOKIE, deviceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
    path: "/",
  });
}

export async function GET(request: Request) {
  const deviceId = await deviceIdOf(request);
  if (!deviceId) return NextResponse.json({ ballot: null, deviceId: null });
  await remember(deviceId);
  return NextResponse.json({ ballot: (await getBallot(deviceId)) ?? null, deviceId });
}

export async function POST(request: Request) {
  const parsed = BallotInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid ballot", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  // One device holds one ballot, whether a person or an agent submits it.
  const deviceId = (await deviceIdOf(request)) ?? crypto.randomUUID();
  await remember(deviceId);

  const replaced = Boolean(await getBallot(deviceId));
  const meta: VoterMeta = {
    ...parsed.data.meta,
    ...describeDevice(request.headers.get("user-agent") ?? ""),
  };
  const ballot = await saveBallot(deviceId, parsed.data.picks as Picks, parsed.data.via, meta);
  return NextResponse.json({ ballot, replaced, deviceId });
}
