import { and, count, desc, eq } from "drizzle-orm";

import { wallets, walletTransactions } from "@/config";
import { AppError } from "@/core";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { DBService, dbServiceInstance } from "@/core";

const TRANSACTION_SELECT = {
  id: walletTransactions.id,
  type: walletTransactions.type,
  status: walletTransactions.status,
  amount: walletTransactions.amount,
  balanceAfter: walletTransactions.balanceAfter,
  referenceCode: walletTransactions.referenceCode,
  description: walletTransactions.description,
  processedAt: walletTransactions.processedAt,
  createdAt: walletTransactions.createdAt,
};

/** Max single top-up (safety cap for the mock charge flow): 500,000,000 تومان. */
const MAX_DEPOSIT_AMOUNT = 500_000_000;

type ListTransactionsQuery = {
  page: number;
  limit: number;
  type?: (typeof walletTransactions.$inferSelect)["type"];
};

export class WalletService {
  constructor(private readonly db: DBService) {}

  async findOrCreate(userId: number, tx: DbOrTx = this.db.instance) {
    const [existing] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
    if (existing) return existing;

    await tx.insert(wallets).values({ userId, balance: "0", currencyCode: "IRR" });
    const [created] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
    if (!created) throw new AppError("ایجاد کیف پول ناموفق بود.", 500);
    return created;
  }

  async getBalance(userId: number) {
    const wallet = await this.findOrCreate(userId);
    return Number(wallet.balance);
  }

  async getWallet(userId: number) {
    const wallet = await this.findOrCreate(userId);
    return {
      id: wallet.id,
      balance: Number(wallet.balance),
      currencyCode: wallet.currencyCode,
      isLocked: wallet.isLocked,
    };
  }

  async listTransactions(userId: number, query: ListTransactionsQuery) {
    const wallet = await this.findOrCreate(userId);
    const { page, limit, type } = query;

    const where = and(
      eq(walletTransactions.walletId, wallet.id),
      type ? eq(walletTransactions.type, type) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(TRANSACTION_SELECT)
        .from(walletTransactions)
        .where(where)
        .orderBy(desc(walletTransactions.createdAt), desc(walletTransactions.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(walletTransactions).where(where),
    ]);

    return {
      data: rows,
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async deposit(
    userId: number,
    amount: number,
    description?: string,
    options?: { referenceCode?: string; tx?: DbOrTx },
  ) {
    if (amount <= 0) throw new AppError("مبلغ شارژ نامعتبر است.", 400);
    if (amount > MAX_DEPOSIT_AMOUNT) throw new AppError("مبلغ شارژ بیش از حد مجاز است.", 400);

    const run = async (tx: DbOrTx) => {
      if (options?.referenceCode) {
        const [existing] = await tx
          .select({ id: walletTransactions.id })
          .from(walletTransactions)
          .where(eq(walletTransactions.referenceCode, options.referenceCode))
          .limit(1);
        if (existing) {
          const wallet = await this.findOrCreate(userId, tx);
          return { balance: Number(wallet.balance), deposited: 0, duplicate: true as const };
        }
      }

      const wallet = await this.findOrCreate(userId, tx);
      if (wallet.isLocked) throw new AppError("کیف پول قفل است.", 403);

      const nextBalance = Number(wallet.balance) + amount;
      const now = new Date();

      await tx
        .update(wallets)
        .set({ balance: nextBalance.toFixed(2), updatedAt: now })
        .where(eq(wallets.id, wallet.id));

      const [inserted] = await tx
        .insert(walletTransactions)
        .values({
          walletId: wallet.id,
          type: "DEPOSIT",
          status: "COMPLETED",
          amount: amount.toFixed(2),
          balanceAfter: nextBalance.toFixed(2),
          referenceCode: options?.referenceCode || `TOPUP-${now.getTime()}`,
          description: description?.trim() || "شارژ کیف پول",
          processedAt: now,
        })
        .$returningId();

      const [transaction] = await tx
        .select(TRANSACTION_SELECT)
        .from(walletTransactions)
        .where(eq(walletTransactions.id, inserted.id))
        .limit(1);

      return { balance: nextBalance, deposited: amount, transaction };
    };

    if (options?.tx) return run(options.tx);
    return this.db.instance.transaction(run);
  }

  async purchase(
    userId: number,
    amount: number,
    description: string,
    tx: DbOrTx = this.db.instance,
  ) {
    if (amount <= 0) throw new AppError("مبلغ پرداخت نامعتبر است.", 400);

    const wallet = await this.findOrCreate(userId, tx);
    if (wallet.isLocked) throw new AppError("کیف پول قفل است.", 403);

    const balance = Number(wallet.balance);
    if (balance < amount) {
      throw new AppError("موجودی کیف پول کافی نیست.", 402, {
        balance,
        required: amount,
        shortfall: amount - balance,
      });
    }

    const nextBalance = balance - amount;

    await tx
      .update(wallets)
      .set({ balance: nextBalance.toFixed(2), updatedAt: new Date() })
      .where(eq(wallets.id, wallet.id));

    await tx.insert(walletTransactions).values({
      walletId: wallet.id,
      type: "PURCHASE",
      status: "COMPLETED",
      amount: amount.toFixed(2),
      balanceAfter: nextBalance.toFixed(2),
      description,
      processedAt: new Date(),
    });

    return { balance: nextBalance, spent: amount };
  }

  async adminAdjust(userId: number, input: { amount: number; direction: "credit" | "debit"; description?: string }) {
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError("مبلغ باید بیشتر از صفر باشد.", 400);
    }

    if (input.direction === "credit") {
      return this.deposit(userId, amount, input.description?.trim() || "تنظیم کیف پول توسط ادمین");
    }

    return this.db.instance.transaction(async (tx) => {
      const wallet = await this.findOrCreate(userId, tx);
      if (wallet.isLocked) throw new AppError("کیف پول قفل است.", 403);

      const balance = Number(wallet.balance);
      if (balance < amount) throw new AppError("موجودی کیف پول کافی نیست.", 402);

      const nextBalance = balance - amount;
      const now = new Date();

      await tx
        .update(wallets)
        .set({ balance: nextBalance.toFixed(2), updatedAt: now })
        .where(eq(wallets.id, wallet.id));

      const [inserted] = await tx
        .insert(walletTransactions)
        .values({
          walletId: wallet.id,
          type: "WITHDRAW",
          status: "COMPLETED",
          amount: amount.toFixed(2),
          balanceAfter: nextBalance.toFixed(2),
          referenceCode: `ADMIN-WITHDRAW-${now.getTime()}`,
          description: input.description?.trim() || "برداشت کیف پول توسط ادمین",
          processedAt: now,
        })
        .$returningId();

      const [transaction] = await tx
        .select(TRANSACTION_SELECT)
        .from(walletTransactions)
        .where(eq(walletTransactions.id, inserted.id))
        .limit(1);

      return { balance: nextBalance, withdrawn: amount, transaction };
    });
  }
}

export const walletServiceInstance = new WalletService(dbServiceInstance);
