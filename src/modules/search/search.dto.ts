import { z } from "zod";

export const SEARCH_SCOPES = ["all", "ads", "properties"] as const;
export type SearchScope = (typeof SEARCH_SCOPES)[number];

export const SearchQuerySchema = z.object({
  q: z.string().trim().min(1, "عبارت جستجو الزامی است").max(100),
  scope: z.enum(SEARCH_SCOPES).optional().default("all"),
});

export type SearchQuerySchemaType = z.infer<typeof SearchQuerySchema>;
