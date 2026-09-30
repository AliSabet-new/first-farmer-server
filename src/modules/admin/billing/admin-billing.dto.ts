import { z } from "zod";

import { PaginationQuerySchema } from "@/common";
import {
  GATEWAY_FULFILLMENT_STATUSES,
  GATEWAY_PAYMENT_PURPOSES,
  GATEWAY_PAYMENT_STATUSES,
  INVOICE_SOURCE_TYPES,
  INVOICE_STATUSES,
  TRANSACTION_TYPES,
  WALLET_HOLD_REASONS,
  WALLET_HOLD_STATUSES,
} from "@/config/schema/enums";

export const AdminBillingOverviewQuery = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const AdminBillingPaymentsQuery = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(GATEWAY_PAYMENT_STATUSES).optional(),
  fulfillmentStatus: z.enum(GATEWAY_FULFILLMENT_STATUSES).optional(),
  purpose: z.enum(GATEWAY_PAYMENT_PURPOSES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const AdminBillingTransactionsQuery = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  type: z.enum(TRANSACTION_TYPES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const AdminBillingHoldsQuery = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(WALLET_HOLD_STATUSES).optional(),
  reason: z.enum(WALLET_HOLD_REASONS).optional(),
});

export const AdminBillingInvoicesQuery = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
  sourceType: z.enum(INVOICE_SOURCE_TYPES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const AdminBillingHoldActionBody = z.object({
  description: z.string().trim().min(1).max(500).optional(),
});

export const AdminBillingWalletAdjustBody = z.object({
  amount: z.coerce.number().positive("مبلغ باید بیشتر از صفر باشد"),
  direction: z.enum(["credit", "debit"]),
  description: z.string().trim().min(1).max(500).optional(),
  allowCredit: z.coerce.boolean().optional().default(false),
});

export const AdminBillingIssueInvoiceBody = z.object({
  sourceType: z.enum(["PAYMENT", "WALLET_PURCHASE", "MANUAL"]),
  sourceId: z.string().trim().min(1).max(64).optional(),
  userId: z.coerce.number().int().positive().optional(),
  amount: z.coerce.number().positive().optional(),
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(2000).optional(),
});

export type AdminBillingOverviewQueryType = z.infer<typeof AdminBillingOverviewQuery>;
export type AdminBillingPaymentsQueryType = z.infer<typeof AdminBillingPaymentsQuery>;
export type AdminBillingTransactionsQueryType = z.infer<typeof AdminBillingTransactionsQuery>;
export type AdminBillingHoldsQueryType = z.infer<typeof AdminBillingHoldsQuery>;
export type AdminBillingInvoicesQueryType = z.infer<typeof AdminBillingInvoicesQuery>;
export type AdminBillingHoldActionBodyType = z.infer<typeof AdminBillingHoldActionBody>;
export type AdminBillingWalletAdjustBodyType = z.infer<typeof AdminBillingWalletAdjustBody>;
export type AdminBillingIssueInvoiceBodyType = z.infer<typeof AdminBillingIssueInvoiceBody>;
