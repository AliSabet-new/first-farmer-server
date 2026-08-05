import { z } from "zod";

import { LISTING_PROMOTION_TYPES, PROMOTABLE_ENTITY_TYPES, PROMOTION_STYLE_BADGES, SPECIAL_SALE_DAY_OPTIONS } from "@/config/schema/enums";

export const ListingPromotionEntityParamSchema = z.object({
  entity: z.enum(PROMOTABLE_ENTITY_TYPES),
});

export const ListingPromotionPurchaseBodySchema = z.object({
  type: z.enum(LISTING_PROMOTION_TYPES),
  discountPercent: z.coerce.number().min(1).max(100).optional(),
  specialSaleDays: z.coerce
    .number()
    .int()
    .refine((value) => (SPECIAL_SALE_DAY_OPTIONS as readonly number[]).includes(value))
    .optional(),
  promotionStyleBadge: z.enum(PROMOTION_STYLE_BADGES).optional(),
});

export type ListingPromotionPurchaseBodyType = z.infer<typeof ListingPromotionPurchaseBodySchema>;

/** Admin grant: can force type change, clear discount (0), or remove promotion entirely. */
export const AdminListingPromotionGrantBodySchema = z
  .object({
    clearPromotion: z.coerce.boolean().optional(),
    clearDiscount: z.coerce.boolean().optional(),
    type: z.enum(LISTING_PROMOTION_TYPES).optional(),
    discountPercent: z.coerce.number().min(0).max(100).optional(),
    specialSaleDays: z.coerce
      .number()
      .int()
      .refine((value) => (SPECIAL_SALE_DAY_OPTIONS as readonly number[]).includes(value))
      .optional(),
    promotionStyleBadge: z.enum(PROMOTION_STYLE_BADGES).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.clearPromotion) return;

    if (!data.type) {
      ctx.addIssue({ code: "custom", message: "نوع ارتقاء الزامی است.", path: ["type"] });
      return;
    }

    if (data.type === "DISCOUNT" && (data.discountPercent == null || data.discountPercent < 1)) {
      ctx.addIssue({ code: "custom", message: "درصد تخفیف الزامی است.", path: ["discountPercent"] });
    }

    if (data.type === "SPECIAL_SALE" && !data.specialSaleDays) {
      ctx.addIssue({ code: "custom", message: "مدت فروش ویژه الزامی است.", path: ["specialSaleDays"] });
    }
  });

export type AdminListingPromotionGrantBodyType = z.infer<typeof AdminListingPromotionGrantBodySchema>;

export const ListingPromotionListingParamSchema = z.object({
  entity: z.enum(PROMOTABLE_ENTITY_TYPES),
  id: z.coerce.number().int().positive(),
});

export type ListingPromotionListingParamType = z.infer<typeof ListingPromotionListingParamSchema>;
