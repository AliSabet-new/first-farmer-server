import { Router } from "express";

import { validate } from "@/core";
import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminBillingController } from "@modules/admin/billing/admin-billing.controller";
import {
  AdminBillingHoldActionBody,
  AdminBillingHoldsQuery,
  AdminBillingInvoicesQuery,
  AdminBillingIssueInvoiceBody,
  AdminBillingOverviewQuery,
  AdminBillingPaymentsQuery,
  AdminBillingTransactionsQuery,
  AdminBillingWalletAdjustBody,
} from "@modules/admin/billing/admin-billing.dto";
import { z } from "zod";

const router = Router();

const UserIdParamSchema = z.object({
  userId: z.coerce.number().int().positive(),
});

router.get("/overview", validate({ query: AdminBillingOverviewQuery }), adminBillingController.overview);

router.get("/payments", validate({ query: AdminBillingPaymentsQuery }), adminBillingController.payments);
router.get("/payments/:id", validate({ params: AdminIntIdParamSchema }), adminBillingController.payment);
router.post("/payments/:id/retry-fulfill", validate({ params: AdminIntIdParamSchema }), adminBillingController.retryPayment);

router.get("/transactions", validate({ query: AdminBillingTransactionsQuery }), adminBillingController.transactions);
router.get("/transactions/:id", validate({ params: AdminIntIdParamSchema }), adminBillingController.transaction);

router.get("/holds", validate({ query: AdminBillingHoldsQuery }), adminBillingController.holds);
router.post(
  "/holds/:id/release",
  validate({ params: AdminIntIdParamSchema, body: AdminBillingHoldActionBody }),
  adminBillingController.releaseHold,
);
router.post(
  "/holds/:id/forfeit",
  validate({ params: AdminIntIdParamSchema, body: AdminBillingHoldActionBody }),
  adminBillingController.forfeitHold,
);

router.post(
  "/wallets/:userId/adjust",
  validate({ params: UserIdParamSchema, body: AdminBillingWalletAdjustBody }),
  adminBillingController.adjustWallet,
);

router.get("/invoices", validate({ query: AdminBillingInvoicesQuery }), adminBillingController.invoices);
router.get("/invoices/:id", validate({ params: AdminIntIdParamSchema }), adminBillingController.invoice);
router.post("/invoices/issue", validate({ body: AdminBillingIssueInvoiceBody }), adminBillingController.issueInvoice);
router.post("/invoices/:id/void", validate({ params: AdminIntIdParamSchema }), adminBillingController.voidInvoice);

export { router as adminBillingRoutes };
