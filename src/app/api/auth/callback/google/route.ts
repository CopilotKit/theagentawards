import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { googleSignIn, mayBeAdmin, publicOrigin, signIn } from "@/lib/admin";

/** Step two of Google sign-in: trade the code for the account's identity, and let the admin in. */
export async function GET(request: Request) {
  const origin = publicOrigin(request);
  const back = (error?: string) =>
    NextResponse.redirect(`${origin}/admin${error ? `?error=${error}` : ""}`);

  const google = googleSignIn();
  if (!google) return back("off");

  const params = new URL(request.url).searchParams;
  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete({ name: "oauth_state", path: "/api/auth" });
  const code = params.get("code");
  if (!code || !expected || params.get("state") !== expected) return back("failed");

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: google.clientId,
      client_secret: google.clientSecret,
      redirect_uri: `${origin}/api/auth/callback/google`,
      grant_type: "authorization_code",
    }),
  }).catch(() => null);
  if (!response?.ok) return back("failed");

  // The identity token came straight from Google over TLS, in answer to our
  // own secret, so its contents can be read without checking its signature.
  const { id_token } = (await response.json()) as { id_token?: string };
  let account: { aud?: string; iss?: string; email?: string; email_verified?: boolean; hd?: string };
  try {
    account = JSON.parse(Buffer.from(id_token!.split(".")[1], "base64url").toString());
  } catch {
    return back("failed");
  }
  const fromGoogle =
    account.aud === google.clientId &&
    (account.iss === "https://accounts.google.com" || account.iss === "accounts.google.com");
  if (!fromGoogle) return back("failed");
  if (!mayBeAdmin(account)) return back("denied");

  await signIn();
  return back();
}
