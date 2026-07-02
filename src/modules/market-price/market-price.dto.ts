import { z } from "zod";

export const MarketPriceLandingQuerySchema = z.object({
  hubLimit: z.coerce.number().int().min(1).max(10).default(3),
  itemsPerHub: z.coerce.number().int().min(1).max(20).default(8),
});

export const MarketHubSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(150),
});

export type MarketPriceLandingQuerySchemaType = z.infer<typeof MarketPriceLandingQuerySchema>;
