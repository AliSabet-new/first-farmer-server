import { z } from "zod";

import { GATEWAY_PAYMENT_PURPOSES, LISTING_PROMOTION_TYPES, PROMOTABLE_ENTITY_TYPES } from "@/config/schema/enums";

export const WalletTopUpInitiateBodySchema = z.object({
  purpose: z.literal("WALLET_TOPUP").default("WALLET_TOPUP"),
  amount: z.coerce.number().int().min(1_000).max(500_000_000),
});

export type WalletTopUpInitiateBodyType = z.infer<typeof WalletTopUpInitiateBodySchema>;

export const PaymentPublicIdParamSchema = z.object({
  publicId: z.string().uuid(),
});

export type PaymentPublicIdParamType = z.infer<typeof PaymentPublicIdParamSchema>;

export const SepCallbackBodySchema = z
  .object({
    State: z.union([z.string(), z.number()]).optional(),
    Status: z.union([z.string(), z.number()]).optional(),
    MID: z.union([z.string(), z.number()]).optional(),
    RRN: z.union([z.string(), z.number()]).optional(),
    RefNum: z.union([z.string(), z.number()]).optional(),
    ResNum: z.union([z.string(), z.number()]).optional(),
    TraceNo: z.union([z.string(), z.number()]).optional(),
    Amount: z.union([z.string(), z.number()]).optional(),
    TerminalId: z.union([z.string(), z.number()]).optional(),
    ResCode: z.union([z.string(), z.number()]).optional(),
  })
  .passthrough();

export type SepCallbackBodyType = z.infer<typeof SepCallbackBodySchema>;

export const PromotionPaymentMetadataSchema = z.object({
  entity: z.enum(PROMOTABLE_ENTITY_TYPES),
  listingId: z.coerce.number().int().positive(),
  type: z.enum(LISTING_PROMOTION_TYPES),
  discountPercent: z.coerce.number().min(1).max(100).optional(),
  specialSaleDays: z.coerce.number().int().optional(),
  promotionStyleBadge: z.string().trim().min(1).max(64).optional(),
  promotionAmount: z.coerce.number().positive(),
  returnPath: z.string().trim().max(255).optional(),
});

export type PromotionPaymentMetadata = z.infer<typeof PromotionPaymentMetadataSchema>;

export type PaymentMetadata = PromotionPaymentMetadata | { returnPath?: string };

export { GATEWAY_PAYMENT_PURPOSES };
