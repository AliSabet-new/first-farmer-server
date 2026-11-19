import { z } from "zod";

export const SEARCH_SCOPES = ["all", "ads", "properties"] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];

export const SearchQuerySchema = z.object({
  q: z.string().trim().min(1, "عبارت جستجو الزامی است").max(100),
  scope: z.enum(SEARCH_SCOPES).optional().default("all"),
  /** When true, skip silent typo rewrite and search the normalized original. */
  forceOriginal: z
    .union([z.literal("1"), z.literal("true"), z.literal("0"), z.literal("false"), z.boolean()])
    .optional()
    .transform((value) => value === true || value === "1" || value === "true"),
});

export type SearchQuerySchemaType = z.infer<typeof SearchQuerySchema>;
