import { z } from "zod";

import { TRANSACTION_TYPES, WALLET_HOLD_STATUSES } from "@/config/schema";

export const WalletTransactionsQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  type: z.enum(TRANSACTION_TYPES).optional(),
});

export const WalletHoldsQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(WALLET_HOLD_STATUSES).optional(),
});

export const WalletDepositBodySchema = z.object({
  amount: z.coerce.number().int().positive().max(500_000_000),
  description: z.string().trim().max(255).optional(),
});

export type WalletTransactionsQueryType = z.infer<typeof WalletTransactionsQuery>;
export type WalletHoldsQueryType = z.infer<typeof WalletHoldsQuery>;
export type WalletDepositBodyType = z.infer<typeof WalletDepositBodySchema>;
