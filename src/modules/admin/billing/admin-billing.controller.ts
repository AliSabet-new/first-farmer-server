import { ApiResponse, catchAsync } from "@/core";

import { adminBillingService, AdminBillingService } from "@modules/admin/billing/admin-billing.service";
import type {
  AdminBillingHoldActionBodyType,
  AdminBillingHoldsQueryType,
  AdminBillingInvoicesQueryType,
  AdminBillingIssueInvoiceBodyType,
  AdminBillingOverviewQueryType,
  AdminBillingPaymentsQueryType,
  AdminBillingTransactionsQueryType,
  AdminBillingWalletAdjustBodyType,
} from "@modules/admin/billing/admin-billing.dto";

export class AdminBillingController {
  constructor(private readonly service: AdminBillingService) {}

  overview = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as AdminBillingOverviewQueryType | undefined) ?? {};
    res.json(ApiResponse.success(await this.service.overview(query)));
  });

  payments = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as AdminBillingPaymentsQueryType | undefined) ?? { page: 0, limit: 20 };
    res.json(ApiResponse.success(await this.service.listPayments(query)));
  });

  payment = catchAsync(async (req, res) => {
    res.json(ApiResponse.success(await this.service.getPayment(Number(req.params.id))));
  });

  retryPayment = catchAsync(async (req, res) => {
    res.json(ApiResponse.success(await this.service.retryPayment(Number(req.params.id)), "تکمیل پرداخت دوباره انجام شد"));
  });

  transactions = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as AdminBillingTransactionsQueryType | undefined) ?? { page: 0, limit: 20 };
    res.json(ApiResponse.success(await this.service.listTransactions(query)));
  });

  transaction = catchAsync(async (req, res) => {
    res.json(ApiResponse.success(await this.service.getTransaction(Number(req.params.id))));
  });

  holds = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as AdminBillingHoldsQueryType | undefined) ?? { page: 0, limit: 20 };
    res.json(ApiResponse.success(await this.service.listHolds(query)));
  });

  releaseHold = catchAsync<AdminBillingHoldActionBodyType>(async (req, res) => {
    res.json(ApiResponse.success(await this.service.releaseHold(Number(req.params.id), req.body), "وجه امانی آزاد شد"));
  });

  forfeitHold = catchAsync<AdminBillingHoldActionBodyType>(async (req, res) => {
    res.json(ApiResponse.success(await this.service.forfeitHold(Number(req.params.id), req.body), "وجه امانی ضبط شد"));
  });

  adjustWallet = catchAsync<AdminBillingWalletAdjustBodyType>(async (req, res) => {
    res.json(
      ApiResponse.success(
        await this.service.adjustWallet(Number(req.params.userId), req.body),
        "کیف پول به‌روزرسانی شد",
      ),
    );
  });

  invoices = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as AdminBillingInvoicesQueryType | undefined) ?? { page: 0, limit: 20 };
    res.json(ApiResponse.success(await this.service.listInvoices(query)));
  });

  invoice = catchAsync(async (req, res) => {
    res.json(ApiResponse.success(await this.service.getInvoice(Number(req.params.id))));
  });

  issueInvoice = catchAsync<AdminBillingIssueInvoiceBodyType>(async (req, res) => {
    res.status(201).json(ApiResponse.success(await this.service.issueInvoice(req.userId!, req.body), "صورتحساب صادر شد"));
  });

  voidInvoice = catchAsync(async (req, res) => {
    res.json(ApiResponse.success(await this.service.voidInvoice(Number(req.params.id), req.userId!), "صورتحساب باطل شد"));
  });
}

export const adminBillingController = new AdminBillingController(adminBillingService);
