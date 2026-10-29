import { z } from "zod";

export const CompareOverviewQuerySchema = z
  .object({
    commodityId: z.coerce.number().int().positive().optional(),
    trackedItemId: z.coerce.number().int().positive().optional(),
    q: z.string().trim().min(1).max(100).optional(),
    cityId: z.coerce.number().int().positive().optional(),
  })
  .refine((value) => value.commodityId != null || value.trackedItemId != null || Boolean(value.q?.trim()), {
    message: "یکی از commodityId، trackedItemId یا q لازم است.",
  });

export const CompareHomeQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

export const CompareSearchQuerySchema = z.object({
  q: z.string().trim().min(1, "عبارت جستجو الزامی است").max(100),
});

/** Shared q-only query for resolve + marketplace. */
export const CompareResolveQuerySchema = CompareSearchQuerySchema;
export const CompareMarketplaceQuerySchema = CompareSearchQuerySchema;

export const CompareHandoffInsightsQuerySchema = z.object({
  q: z.string().trim().min(1, "عبارت جستجو الزامی است").max(100),
  lane: z
    .enum([
      "products",
      "ads",
      "inputsSuppliers",
      "equipmentSuppliers",
      "productSuppliers",
    ])
    .optional(),
});

export type CompareOverviewQuerySchemaType = z.infer<typeof CompareOverviewQuerySchema>;
export type CompareHomeQuerySchemaType = z.infer<typeof CompareHomeQuerySchema>;
export type CompareSearchQuerySchemaType = z.infer<typeof CompareSearchQuerySchema>;
export type CompareResolveQuerySchemaType = z.infer<typeof CompareResolveQuerySchema>;
export type CompareMarketplaceQuerySchemaType = z.infer<typeof CompareMarketplaceQuerySchema>;
export type CompareHandoffInsightsQuerySchemaType = z.infer<
  typeof CompareHandoffInsightsQuerySchema
>;
