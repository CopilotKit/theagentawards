import { NextResponse } from "next/server";
import { z } from "zod";
import { CATEGORY_IDS } from "@/lib/categories";
import { SplitBySchema } from "@/lib/schema";
import { getResults, type SplitBy } from "@/lib/store";

export const dynamic = "force-dynamic";

const Category = z.enum(CATEGORY_IDS).optional().catch(undefined);

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const category = Category.parse(params.get("category") ?? undefined);
  const splitBy = SplitBySchema.catch("none").parse(params.get("splitBy") ?? "none");
  return NextResponse.json(await getResults(category, splitBy as SplitBy));
}
