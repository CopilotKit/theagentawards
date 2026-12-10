import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_DOMAIN, googleSignIn, publicOrigin } from "@/lib/admin";

/** Step one of Google sign-in: send the browser to Google, with a one-time value to check on the way back. */
export async function GET(request: Request) {
  const google = googleSignIn();
  const origin = publicOrigin(request);
  if (!google) return NextResponse.redirect(`${origin}/admin?error=off`);

  const state = crypto.randomUUID();
  (await cookies()).set("oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 600,
    path: "/api/auth",
  });

  const query = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: `${origin}/api/auth/callback/google`,
    response_type: "code",
    scope: "openid email",
    state,
    hd: ADMIN_DOMAIN, // A hint to Google's account picker. The callback does the real check.
    prompt: "select_account",
  });
  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${query}`);
}
