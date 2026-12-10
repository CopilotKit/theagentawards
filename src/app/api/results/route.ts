import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { z } from "zod";
import { CATEGORY_IDS } from "@/lib/categories";
import { SplitBySchema } from "@/lib/schema";
import { getResults, type SplitBy } from "@/lib/store";

export const dynamic = "force-dynamic";

const Category = z.enum(CATEGORY_IDS).optional().catch(undefined);

/** The standings stay sealed until the reveal: only the admin, or a script with the admin token, can read them. */
export async function GET(request: Request) {
  const token = process.env.ADMIN_TOKEN;
  const hasToken = Boolean(token) && request.headers.get("x-admin-token") === token;
  if (!hasToken && !(await isAdmin())) {
    return NextResponse.json({ error: "Sign in at /admin" }, { status: 401 });
  }
  const params = new URL(request.url).searchParams;
  const category = Category.parse(params.get("category") ?? undefined);
  const splitBy = SplitBySchema.catch("none").parse(params.get("splitBy") ?? "none");
  return NextResponse.json(await getResults(category, splitBy as SplitBy));
}
