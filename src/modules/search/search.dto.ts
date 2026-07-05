import { z } from "zod";

export const SearchQuerySchema = z.object({
  q: z.string().trim().min(1, "عبارت جستجو الزامی است").max(100),
});

export type SearchQuerySchemaType = z.infer<typeof SearchQuerySchema>;
