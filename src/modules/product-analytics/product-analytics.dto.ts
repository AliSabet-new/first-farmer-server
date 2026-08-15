import { z } from "zod";

export const ProductAnalyticsQuerySchema = z.object({
  provinceId: z.coerce.number().int().positive(),
  cityId: z.coerce.number().int().positive().optional(),
  /** زراعی = crop, باغی = orchard (fruits subtree). */
  productType: z.enum(["زراعی", "باغی"]).default("زراعی"),
});

export type ProductAnalyticsQuerySchemaType = z.infer<typeof ProductAnalyticsQuerySchema>;
