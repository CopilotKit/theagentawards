import { cookies } from "next/headers";
import { z } from "zod";
import { BallotPage } from "@/components/ballot-page";
import { getBallot } from "@/lib/store";

/**
 * The ballot. The server looks up this device's ballot from its cookie first,
 * so a past voter is sent the "Ballot cast" screen and never sees the form flash.
 */
export default async function Page() {
  const deviceId = z.string().uuid().safeParse((await cookies()).get("device")?.value);
  // A database error here must not take the page down: the page asks again itself.
  const ballot = deviceId.success
    ? await getBallot(deviceId.data).catch(() => undefined)
    : undefined;
  return (
    <BallotPage
      initialSaved={ballot ? { picks: ballot.picks, via: ballot.via } : null}
    />
  );
}
