import { z } from "zod";

import { BUSINESS_KINDS } from "@/config/schema/enums";

export const SupplyOrderIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const SupplyContractPayBodySchema = z.object({
  returnPath: z.string().trim().max(255).optional(),
});

export type SupplyContractPayBodyType = z.infer<typeof SupplyContractPayBodySchema>;

export const SupplyInitialPaymentMetadataSchema = z.object({
  kind: z.enum(BUSINESS_KINDS),
  orderId: z.coerce.number().int().positive(),
  acceptFee: z.coerce.number().min(0),
  depositAmount: z.coerce.number().min(0),
  totalAmount: z.coerce.number().positive(),
  returnPath: z.string().trim().max(255).optional(),
});

export type SupplyInitialPaymentMetadata = z.infer<typeof SupplyInitialPaymentMetadataSchema>;

export const SupplyFinalPaymentMetadataSchema = z.object({
  kind: z.enum(BUSINESS_KINDS),
  orderId: z.coerce.number().int().positive(),
  finalAmount: z.coerce.number().positive(),
  returnPath: z.string().trim().max(255).optional(),
});

export type SupplyFinalPaymentMetadata = z.infer<typeof SupplyFinalPaymentMetadataSchema>;

export const LockCollateralBodySchema = z.object({
  amount: z.coerce.number().positive().optional(),
});

export type LockCollateralBodyType = z.infer<typeof LockCollateralBodySchema>;
