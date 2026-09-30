import { and, count, desc, eq, gte, isNull, like, lte, or, sql, type SQL } from "drizzle-orm";

import {
  invoices,
  payments,
  users,
  walletHolds,
  wallets,
  walletTransactions,
} from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { AdminUtils } from "@modules/admin/admin.utils";
import { invoiceServiceInstance } from "@modules/billing/invoice.service";
import { paymentServiceInstance } from "@modules/payment/payment.service";
import { walletServiceInstance } from "@modules/wallet/wallet.service";

import type {
  AdminBillingHoldsQueryType,
  AdminBillingHoldActionBodyType,
  AdminBillingInvoicesQueryType,
  AdminBillingIssueInvoiceBodyType,
  AdminBillingOverviewQueryType,
  AdminBillingPaymentsQueryType,
  AdminBillingTransactionsQueryType,
  AdminBillingWalletAdjustBodyType,
} from "@modules/admin/billing/admin-billing.dto";

const userColumns = {
  userId: users.id,
  userPhone: users.phone,
  userFirstName: users.firstName,
  userLastName: users.lastName,
};

const money = (value: unknown) => Math.round(Number(value ?? 0));

export class AdminBillingService {
  constructor(private readonly db: DBService) {}

  async overview(query: AdminBillingOverviewQueryType) {
    const to = query.to ?? new Date();
    const from = query.from ?? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);

    const paymentRange = and(gte(payments.createdAt, from), lte(payments.createdAt, to));
    const txRange = and(
      gte(walletTransactions.createdAt, from),
      lte(walletTransactions.createdAt, to),
      eq(walletTransactions.status, "COMPLETED"),
    );

    const [
      [paymentTotals],
      [txTotals],
      [walletTotals],
      [failedCount],
      [activeHolds],
      [lockedWallets],
      recentFailed,
    ] = await Promise.all([
      this.db.instance
        .select({
          count: count(),
          paidCount: sql<number>`SUM(CASE WHEN ${payments.status} = 'PAID' THEN 1 ELSE 0 END)`,
          paidAmount: sql<string>`COALESCE(SUM(CASE WHEN ${payments.status} = 'PAID' THEN ${payments.amount} ELSE 0 END), 0)`,
          pendingCount: sql<number>`SUM(CASE WHEN ${payments.status} = 'PENDING' THEN 1 ELSE 0 END)`,
          failedFulfillment: sql<number>`SUM(CASE WHEN ${payments.status} = 'PAID' AND ${payments.fulfillmentStatus} = 'FAILED' THEN 1 ELSE 0 END)`,
        })
        .from(payments)
        .where(paymentRange),
      this.db.instance
        .select({
          deposits: sql<string>`COALESCE(SUM(CASE WHEN ${walletTransactions.type} = 'DEPOSIT' THEN ${walletTransactions.amount} ELSE 0 END), 0)`,
          purchases: sql<string>`COALESCE(SUM(CASE WHEN ${walletTransactions.type} = 'PURCHASE' THEN ${walletTransactions.amount} ELSE 0 END), 0)`,
          withdrawals: sql<string>`COALESCE(SUM(CASE WHEN ${walletTransactions.type} = 'WITHDRAW' THEN ${walletTransactions.amount} ELSE 0 END), 0)`,
          bonuses: sql<string>`COALESCE(SUM(CASE WHEN ${walletTransactions.type} = 'BONUS_CREDIT' THEN ${walletTransactions.amount} ELSE 0 END), 0)`,
        })
        .from(walletTransactions)
        .where(txRange),
      this.db.instance
        .select({
          cash: sql<string>`COALESCE(SUM(${wallets.balance}), 0)`,
          bonus: sql<string>`COALESCE(SUM(${wallets.bonusBalance}), 0)`,
          held: sql<string>`COALESCE(SUM(${wallets.balanceHeld}), 0)`,
          debt: sql<string>`COALESCE(SUM(CASE WHEN ${wallets.balance} < 0 THEN ABS(${wallets.balance}) ELSE 0 END), 0)`,
        })
        .from(wallets),
      this.db.instance
        .select({ total: count() })
        .from(payments)
        .where(and(eq(payments.status, "PAID"), eq(payments.fulfillmentStatus, "FAILED"))),
      this.db.instance
        .select({
          total: count(),
          amount: sql<string>`COALESCE(SUM(${walletHolds.amount}), 0)`,
        })
        .from(walletHolds)
        .where(eq(walletHolds.status, "ACTIVE")),
      this.db.instance.select({ total: count() }).from(wallets).where(eq(wallets.isLocked, true)),
      this.db.instance
        .select({
          id: payments.id,
          publicId: payments.publicId,
          amount: payments.amount,
          purpose: payments.purpose,
          failureReason: payments.failureReason,
          createdAt: payments.createdAt,
          ...userColumns,
        })
        .from(payments)
        .innerJoin(users, eq(users.id, payments.userId))
        .where(and(eq(payments.status, "PAID"), eq(payments.fulfillmentStatus, "FAILED")))
        .orderBy(desc(payments.createdAt))
        .limit(5),
    ]);

    const paidCount = Number(paymentTotals?.paidCount ?? 0);
    const paymentCount = Number(paymentTotals?.count ?? 0);

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      payments: {
        count: paymentCount,
        paidCount,
        paidAmount: money(paymentTotals?.paidAmount),
        pendingCount: Number(paymentTotals?.pendingCount ?? 0),
        successRate: paymentCount === 0 ? 0 : Math.round((paidCount / paymentCount) * 100),
        failedFulfillment: Number(failedCount?.total ?? 0),
      },
      ledger: {
        deposits: money(txTotals?.deposits),
        purchases: money(txTotals?.purchases),
        withdrawals: money(txTotals?.withdrawals),
        bonuses: money(txTotals?.bonuses),
      },
      wallets: {
        cash: money(walletTotals?.cash),
        bonusLiability: money(walletTotals?.bonus),
        held: money(walletTotals?.held),
        debt: money(walletTotals?.debt),
        lockedCount: Number(lockedWallets?.total ?? 0),
      },
      holds: {
        activeCount: Number(activeHolds?.total ?? 0),
        activeAmount: money(activeHolds?.amount),
      },
      alerts: {
        failedPayments: recentFailed.map((row) => ({ ...row, amount: money(row.amount) })),
      },
    };
  }

  async listPayments(query: AdminBillingPaymentsQueryType) {
    const filters = [
      query.status ? eq(payments.status, query.status) : undefined,
      query.fulfillmentStatus ? eq(payments.fulfillmentStatus, query.fulfillmentStatus) : undefined,
      query.purpose ? eq(payments.purpose, query.purpose) : undefined,
      query.from ? gte(payments.createdAt, query.from) : undefined,
      query.to ? lte(payments.createdAt, query.to) : undefined,
      query.search
        ? or(
            like(payments.publicId, `%${query.search.trim()}%`),
            like(payments.refNum, `%${query.search.trim()}%`),
            like(payments.resNum, `%${query.search.trim()}%`),
            like(payments.rrn, `%${query.search.trim()}%`),
            like(users.phone, `%${query.search.trim()}%`),
            like(users.firstName, `%${query.search.trim()}%`),
            like(users.lastName, `%${query.search.trim()}%`),
          )
        : undefined,
    ].filter(Boolean) as SQL[];

    const where = filters.length ? and(...filters) : undefined;
    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: payments.id,
          publicId: payments.publicId,
          purpose: payments.purpose,
          status: payments.status,
          fulfillmentStatus: payments.fulfillmentStatus,
          amount: payments.amount,
          refNum: payments.refNum,
          rrn: payments.rrn,
          failureReason: payments.failureReason,
          paidAt: payments.paidAt,
          createdAt: payments.createdAt,
          ...userColumns,
        })
        .from(payments)
        .innerJoin(users, eq(users.id, payments.userId))
        .where(where)
        .orderBy(desc(payments.createdAt))
        .limit(query.limit)
        .offset(query.page * query.limit),
      this.db.instance.select({ total: count() }).from(payments).innerJoin(users, eq(users.id, payments.userId)).where(where),
    ]);

    return {
      data: data.map((row) => ({ ...row, amount: money(row.amount) })),
      pagination: AdminUtils.buildPagination(query.page, query.limit, total),
    };
  }

  async getPayment(id: number) {
    const [row] = await this.db.instance
      .select({
        id: payments.id,
        publicId: payments.publicId,
        purpose: payments.purpose,
        status: payments.status,
        fulfillmentStatus: payments.fulfillmentStatus,
        gateway: payments.gateway,
        amount: payments.amount,
        resNum: payments.resNum,
        refNum: payments.refNum,
        rrn: payments.rrn,
        traceNo: payments.traceNo,
        metadata: payments.metadata,
        failureReason: payments.failureReason,
        expiresAt: payments.expiresAt,
        paidAt: payments.paidAt,
        fulfilledAt: payments.fulfilledAt,
        createdAt: payments.createdAt,
        ...userColumns,
      })
      .from(payments)
      .innerJoin(users, eq(users.id, payments.userId))
      .where(eq(payments.id, id))
      .limit(1);
    if (!row) throw new AppError("پرداخت یافت نشد.", 404);
    return { ...row, amount: money(row.amount) };
  }

  async retryPayment(id: number) {
    const updated = await paymentServiceInstance.adminRetryFulfill(id);
    return this.getPayment(updated.id);
  }

  async listTransactions(query: AdminBillingTransactionsQueryType) {
    const search = query.search?.trim();
    const filters = [
      query.type ? eq(walletTransactions.type, query.type) : undefined,
      query.from ? gte(walletTransactions.createdAt, query.from) : undefined,
      query.to ? lte(walletTransactions.createdAt, query.to) : undefined,
      search
        ? or(
            like(walletTransactions.referenceCode, `%${search}%`),
            like(walletTransactions.description, `%${search}%`),
            like(users.phone, `%${search}%`),
            like(users.firstName, `%${search}%`),
            like(users.lastName, `%${search}%`),
          )
        : undefined,
    ].filter(Boolean) as SQL[];
    const where = filters.length ? and(...filters) : undefined;

    const base = this.db.instance
      .select({
        id: walletTransactions.id,
        type: walletTransactions.type,
        status: walletTransactions.status,
        amount: walletTransactions.amount,
        balanceAfter: walletTransactions.balanceAfter,
        bonusAfter: walletTransactions.bonusAfter,
        heldAfter: walletTransactions.heldAfter,
        referenceCode: walletTransactions.referenceCode,
        referenceType: walletTransactions.referenceType,
        referenceId: walletTransactions.referenceId,
        description: walletTransactions.description,
        createdAt: walletTransactions.createdAt,
        ...userColumns,
      })
      .from(walletTransactions)
      .innerJoin(wallets, eq(wallets.id, walletTransactions.walletId))
      .innerJoin(users, eq(users.id, wallets.userId));

    const [data, [{ total }]] = await Promise.all([
      base.where(where).orderBy(desc(walletTransactions.createdAt)).limit(query.limit).offset(query.page * query.limit),
      this.db.instance
        .select({ total: count() })
        .from(walletTransactions)
        .innerJoin(wallets, eq(wallets.id, walletTransactions.walletId))
        .innerJoin(users, eq(users.id, wallets.userId))
        .where(where),
    ]);

    return {
      data: data.map((row) => ({
        ...row,
        amount: money(row.amount),
        balanceAfter: row.balanceAfter == null ? null : money(row.balanceAfter),
        bonusAfter: row.bonusAfter == null ? null : money(row.bonusAfter),
        heldAfter: row.heldAfter == null ? null : money(row.heldAfter),
      })),
      pagination: AdminUtils.buildPagination(query.page, query.limit, total),
    };
  }

  async getTransaction(id: number) {
    const [row] = await this.db.instance
      .select({
        id: walletTransactions.id,
        type: walletTransactions.type,
        status: walletTransactions.status,
        amount: walletTransactions.amount,
        balanceAfter: walletTransactions.balanceAfter,
        bonusAfter: walletTransactions.bonusAfter,
        heldAfter: walletTransactions.heldAfter,
        referenceCode: walletTransactions.referenceCode,
        referenceType: walletTransactions.referenceType,
        referenceId: walletTransactions.referenceId,
        description: walletTransactions.description,
        processedAt: walletTransactions.processedAt,
        createdAt: walletTransactions.createdAt,
        ...userColumns,
      })
      .from(walletTransactions)
      .innerJoin(wallets, eq(wallets.id, walletTransactions.walletId))
      .innerJoin(users, eq(users.id, wallets.userId))
      .where(eq(walletTransactions.id, id))
      .limit(1);
    if (!row) throw new AppError("تراکنش یافت نشد.", 404);
    return {
      ...row,
      amount: money(row.amount),
      balanceAfter: row.balanceAfter == null ? null : money(row.balanceAfter),
      bonusAfter: row.bonusAfter == null ? null : money(row.bonusAfter),
      heldAfter: row.heldAfter == null ? null : money(row.heldAfter),
    };
  }

  async listHolds(query: AdminBillingHoldsQueryType) {
    const search = query.search?.trim();
    const filters = [
      query.status ? eq(walletHolds.status, query.status) : undefined,
      query.reason ? eq(walletHolds.reason, query.reason) : undefined,
      search
        ? or(
            like(walletHolds.referenceId, `%${search}%`),
            like(walletHolds.description, `%${search}%`),
            like(users.phone, `%${search}%`),
            like(users.firstName, `%${search}%`),
            like(users.lastName, `%${search}%`),
          )
        : undefined,
    ].filter(Boolean) as SQL[];
    const where = filters.length ? and(...filters) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: walletHolds.id,
          amount: walletHolds.amount,
          reason: walletHolds.reason,
          status: walletHolds.status,
          referenceType: walletHolds.referenceType,
          referenceId: walletHolds.referenceId,
          description: walletHolds.description,
          releasedAt: walletHolds.releasedAt,
          forfeitedAt: walletHolds.forfeitedAt,
          createdAt: walletHolds.createdAt,
          ...userColumns,
        })
        .from(walletHolds)
        .innerJoin(users, eq(users.id, walletHolds.userId))
        .where(where)
        .orderBy(desc(walletHolds.createdAt))
        .limit(query.limit)
        .offset(query.page * query.limit),
      this.db.instance
        .select({ total: count() })
        .from(walletHolds)
        .innerJoin(users, eq(users.id, walletHolds.userId))
        .where(where),
    ]);

    return {
      data: data.map((row) => ({ ...row, amount: money(row.amount) })),
      pagination: AdminUtils.buildPagination(query.page, query.limit, total),
    };
  }

  async releaseHold(id: number, body: AdminBillingHoldActionBodyType) {
    const hold = await this.requireHold(id);
    if (hold.status !== "ACTIVE") throw new AppError("فقط وجوه بلوکه فعال قابل آزادسازی هستند.", 409);
    await walletServiceInstance.releaseHold(hold.userId, {
      holdId: hold.id,
      description: body.description || "آزادسازی وجه امانی توسط ادمین",
    });
    return this.requireHold(id);
  }

  async forfeitHold(id: number, body: AdminBillingHoldActionBodyType) {
    const hold = await this.requireHold(id);
    if (hold.status !== "ACTIVE") throw new AppError("فقط وجوه بلوکه فعال قابل ضبط هستند.", 409);
    await walletServiceInstance.forfeitHold(hold.userId, {
      holdId: hold.id,
      description: body.description || "ضبط وجه امانی توسط ادمین",
    });
    return this.requireHold(id);
  }

  async adjustWallet(userId: number, body: AdminBillingWalletAdjustBodyType) {
    const result = await walletServiceInstance.adminAdjust(userId, body);
    return result;
  }

  async listInvoices(query: AdminBillingInvoicesQueryType) {
    const search = query.search?.trim();
    const filters = [
      isNull(invoices.deletedAt),
      query.status ? eq(invoices.status, query.status) : undefined,
      query.sourceType ? eq(invoices.sourceType, query.sourceType) : undefined,
      query.from ? gte(invoices.issuedAt, query.from) : undefined,
      query.to ? lte(invoices.issuedAt, query.to) : undefined,
      search
        ? or(
            like(invoices.publicId, `%${search}%`),
            like(invoices.title, `%${search}%`),
            like(invoices.sourceId, `%${search}%`),
            like(users.phone, `%${search}%`),
            like(users.firstName, `%${search}%`),
            like(users.lastName, `%${search}%`),
          )
        : undefined,
    ].filter(Boolean) as SQL[];
    const where = and(...filters);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: invoices.id,
          publicId: invoices.publicId,
          status: invoices.status,
          sourceType: invoices.sourceType,
          sourceId: invoices.sourceId,
          amount: invoices.amount,
          title: invoices.title,
          issuedAt: invoices.issuedAt,
          voidedAt: invoices.voidedAt,
          ...userColumns,
        })
        .from(invoices)
        .innerJoin(users, eq(users.id, invoices.userId))
        .where(where)
        .orderBy(desc(invoices.issuedAt))
        .limit(query.limit)
        .offset(query.page * query.limit),
      this.db.instance
        .select({ total: count() })
        .from(invoices)
        .innerJoin(users, eq(users.id, invoices.userId))
        .where(where),
    ]);

    return {
      data: data.map((row) => ({ ...row, amount: money(row.amount) })),
      pagination: AdminUtils.buildPagination(query.page, query.limit, total),
    };
  }

  async getInvoice(id: number) {
    const [row] = await this.db.instance
      .select({
        id: invoices.id,
        publicId: invoices.publicId,
        status: invoices.status,
        sourceType: invoices.sourceType,
        sourceId: invoices.sourceId,
        amount: invoices.amount,
        currencyCode: invoices.currencyCode,
        title: invoices.title,
        description: invoices.description,
        lineItems: invoices.lineItems,
        metadata: invoices.metadata,
        issuedAt: invoices.issuedAt,
        voidedAt: invoices.voidedAt,
        issuedByAdminId: invoices.issuedByAdminId,
        ...userColumns,
      })
      .from(invoices)
      .innerJoin(users, eq(users.id, invoices.userId))
      .where(and(eq(invoices.id, id), isNull(invoices.deletedAt)))
      .limit(1);
    if (!row) throw new AppError("صورتحساب یافت نشد.", 404);
    return { ...row, amount: money(row.amount) };
  }

  async issueInvoice(adminId: number, body: AdminBillingIssueInvoiceBodyType) {
    if (body.sourceType === "PAYMENT") {
      const paymentId = Number(body.sourceId);
      if (!Number.isFinite(paymentId) || paymentId <= 0) throw new AppError("شناسه پرداخت الزامی است.", 400);
      const row = await invoiceServiceInstance.issueFromPayment(paymentId, adminId);
      return this.getInvoice(row.id);
    }

    if (body.sourceType === "WALLET_PURCHASE") {
      const txId = Number(body.sourceId);
      if (!Number.isFinite(txId) || txId <= 0) throw new AppError("شناسه تراکنش الزامی است.", 400);
      const txRow = await this.getTransaction(txId);
      if (txRow.type !== "PURCHASE") throw new AppError("فقط تراکنش‌های خرید صورتحساب می‌گیرند.", 409);
      const row = await invoiceServiceInstance.issue({
        userId: txRow.userId,
        amount: txRow.amount,
        title: body.title || txRow.description || "خرید از کیف پول",
        description: body.description || txRow.description,
        sourceType: "WALLET_PURCHASE",
        sourceId: String(txRow.id),
        issuedByAdminId: adminId,
      });
      return this.getInvoice(row.id);
    }

    if (!body.userId || !body.amount || !body.title) {
      throw new AppError("برای صورتحساب دستی کاربر، مبلغ و عنوان الزامی است.", 400);
    }
    const row = await invoiceServiceInstance.issue({
      userId: body.userId,
      amount: body.amount,
      title: body.title,
      description: body.description,
      sourceType: "MANUAL",
      sourceId: null,
      issuedByAdminId: adminId,
    });
    return this.getInvoice(row.id);
  }

  async voidInvoice(id: number, adminId: number) {
    await invoiceServiceInstance.voidInvoice(id, adminId);
    return this.getInvoice(id);
  }

  private async requireHold(id: number) {
    const [row] = await this.db.instance
      .select({
        id: walletHolds.id,
        userId: walletHolds.userId,
        amount: walletHolds.amount,
        reason: walletHolds.reason,
        status: walletHolds.status,
        referenceType: walletHolds.referenceType,
        referenceId: walletHolds.referenceId,
        description: walletHolds.description,
        releasedAt: walletHolds.releasedAt,
        forfeitedAt: walletHolds.forfeitedAt,
        createdAt: walletHolds.createdAt,
      })
      .from(walletHolds)
      .where(eq(walletHolds.id, id))
      .limit(1);
    if (!row) throw new AppError("وجه بلوکه یافت نشد.", 404);
    return { ...row, amount: money(row.amount) };
  }
}

export const adminBillingService = new AdminBillingService(dbServiceInstance);
