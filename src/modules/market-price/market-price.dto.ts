import { z } from "zod";

export const MarketPriceLandingQuerySchema = z.object({
  hubLimit: z.coerce.number().int().min(1).max(10).default(3),
  itemsPerHub: z.coerce.number().int().min(1).max(20).default(8),
});

export const MarketHubSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(150),
});

export const MarketPriceHubIdParamSchema = z.object({
  hubId: z.coerce.number().int().positive(),
});

export const MarketPriceHubItemsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});

export const MarketPriceTrackedItemIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

/** Public history: max 90 days window. */
export const MarketPriceTrackedItemHistoryQuerySchema = z.object({
  from: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  days: z.coerce.number().int().min(7).max(90).default(30),
});

export type MarketPriceLandingQuerySchemaType = z.infer<typeof MarketPriceLandingQuerySchema>;
export type MarketPriceHubItemsQuerySchemaType = z.infer<typeof MarketPriceHubItemsQuerySchema>;
export type MarketPriceTrackedItemHistoryQuerySchemaType = z.infer<
  typeof MarketPriceTrackedItemHistoryQuerySchema
>;
