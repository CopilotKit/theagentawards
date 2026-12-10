import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// One admin, one password. ADMIN_PASSWORD is what the admin types at /admin.
// A signed-in browser holds a cookie: an expiry time signed with ADMIN_TOKEN,
// so the server keeps no sessions and a restart signs nobody out.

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
