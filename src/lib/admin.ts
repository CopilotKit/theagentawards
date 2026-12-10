import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Who may open /admin. Two ways in:
// - Google sign-in, for accounts in the company's Google Workspace. On when
//   GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.
// - A password, ADMIN_PASSWORD. On while that variable is set.
// A signed-in browser holds a cookie: an expiry time signed with ADMIN_TOKEN,
// so the server keeps no sessions and a restart signs nobody out.

/** Only Google accounts in this Workspace domain may sign in. */
export const ADMIN_DOMAIN = "copilotkit.ai";

export const googleSignIn = () =>
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.ADMIN_TOKEN
    ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
    : null;

export const passwordSignIn = () =>
  Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_TOKEN);

/**
 * True when this Google account may be the admin: a verified address in the
 * company domain. If ADMIN_EMAILS is set (comma-separated), it must also be
 * on that list.
 */
export function mayBeAdmin(account: { email?: string; email_verified?: boolean; hd?: string }) {
  const email = account.email?.toLowerCase() ?? "";
  if (!account.email_verified || account.hd !== ADMIN_DOMAIN) return false;
  if (!email.endsWith(`@${ADMIN_DOMAIN}`)) return false;
  const only = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return only.length === 0 || only.includes(email);
}

/** This site's public address, as the browser sees it (the server sits behind a proxy). */
export function publicOrigin(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${protocol}://${host}`;
}

const COOKIE = "admin";
const WEEK = 60 * 60 * 24 * 7;

const sign = (expires: string) =>
  createHmac("sha256", process.env.ADMIN_TOKEN ?? "").update(expires).digest("hex");

/** Compares two strings without leaking, through timing, where they differ. */
function same(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** False when the password is wrong, or when no password or signing key is set. */
export function passwordMatches(candidate: string) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || !process.env.ADMIN_TOKEN) return false;
  return same(candidate, password);
}

export async function signIn() {
  const expires = String(Date.now() + WEEK * 1000);
  (await cookies()).set(COOKIE, `${expires}.${sign(expires)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: WEEK,
    path: "/",
  });
}

/** True when this request comes from the signed-in admin. */
export async function isAdmin() {
  if (!process.env.ADMIN_TOKEN) return false;
  const [expires, signature] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!expires || !signature) return false;
  return same(signature, sign(expires)) && Number(expires) > Date.now();
}
