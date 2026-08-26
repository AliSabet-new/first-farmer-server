import { z } from "zod";

import { BUSINESS_KINDS } from "@/config/schema/enums";

export const SupplyPromotionTierPurchaseSchema = z.object({
  tier: z.enum(["QUICK", "PINNED"]),
  returnPath: z.string().trim().max(255).optional(),
});

export type SupplyPromotionTierPurchaseType = z.infer<typeof SupplyPromotionTierPurchaseSchema>;

export const SupplyBidSlotPackSchema = z.object({
  pack: z.enum(["PLUS_5", "UNLIMITED"]),
  returnPath: z.string().trim().max(255).optional(),
});

export type SupplyBidSlotPackType = z.infer<typeof SupplyBidSlotPackSchema>;

export const SupplyRfpPackPurchaseSchema = z.object({
  pack: z.enum(["PACK_20", "PACK_50", "PACK_100"]),
  returnPath: z.string().trim().max(255).optional(),
});

export type SupplyRfpPackPurchaseType = z.infer<typeof SupplyRfpPackPurchaseSchema>;

export const SupplyRequestPromotionMetadataSchema = z.object({
  kind: z.enum(BUSINESS_KINDS),
  requestId: z.coerce.number().int().positive(),
  action: z.enum(["QUICK", "PINNED", "BID_SLOTS_PLUS_5", "BID_SLOTS_UNLIMITED"]),
  promotionAmount: z.coerce.number().positive(),
  returnPath: z.string().trim().max(255).optional(),
});

export type SupplyRequestPromotionMetadata = z.infer<typeof SupplyRequestPromotionMetadataSchema>;

export const SupplierRfpPackMetadataSchema = z.object({
  kind: z.enum(BUSINESS_KINDS),
  businessId: z.coerce.number().int().positive(),
  pack: z.enum(["PACK_20", "PACK_50", "PACK_100"]),
  credits: z.coerce.number().int().positive(),
  promotionAmount: z.coerce.number().positive(),
  returnPath: z.string().trim().max(255).optional(),
});

export type SupplierRfpPackMetadata = z.infer<typeof SupplierRfpPackMetadataSchema>;
