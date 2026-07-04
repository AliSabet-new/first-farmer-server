import { z } from "zod";

import { LISTING_ENTITY_TYPES, LISTING_PROMOTION_TYPES, SPECIAL_SALE_DAY_OPTIONS } from "@/config/schema/enums";

export const ListingPromotionEntityParamSchema = z.object({
  entity: z.enum(LISTING_ENTITY_TYPES),
});

export const ListingPromotionPurchaseBodySchema = z.object({
  type: z.enum(LISTING_PROMOTION_TYPES),
  discountPercent: z.coerce.number().min(1).max(100).optional(),
  specialSaleDays: z.coerce
    .number()
    .int()
    .refine((value) => (SPECIAL_SALE_DAY_OPTIONS as readonly number[]).includes(value))
    .optional(),
});

export type ListingPromotionPurchaseBodyType = z.infer<typeof ListingPromotionPurchaseBodySchema>;

export const ListingPromotionListingParamSchema = z.object({
  entity: z.enum(LISTING_ENTITY_TYPES),
  id: z.coerce.number().int().positive(),
});

export type ListingPromotionListingParamType = z.infer<typeof ListingPromotionListingParamSchema>;
