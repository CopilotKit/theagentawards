import { z } from "zod";
import { CATEGORIES, nomineeIds, type CategoryId } from "./categories";

const pickShape = Object.fromEntries(
  CATEGORIES.map((c) => [
    c.id,
    z.enum(nomineeIds(c.id)).describe(`Nominee id for "${c.title}"`),
  ]),
) as Record<CategoryId, z.ZodEnum<[string, ...string[]]>>;

/** A full ballot: one nominee id for every category. */
export const PicksSchema = z.object(pickShape);

/** Part of a ballot: nominee ids for some categories. */
export const PartialPicksSchema = PicksSchema.partial();

export const SplitBySchema = z.enum([
  "none",
  "via",
  ...CATEGORIES.map((c) => c.id),
] as [string, ...string[]]);
