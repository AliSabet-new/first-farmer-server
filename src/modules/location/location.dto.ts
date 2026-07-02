import { z } from "zod";

export const CityListQuerySchema = z.object({
  provinceId: z.coerce.number({ error: "انتخاب استان الزامی است" }).int().positive(),
});

export const PlaceSearchQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CityListQuerySchemaType = z.infer<typeof CityListQuerySchema>;
export type PlaceSearchQuerySchemaType = z.infer<typeof PlaceSearchQuerySchema>;
