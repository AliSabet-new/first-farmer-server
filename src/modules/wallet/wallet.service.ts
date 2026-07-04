import { eq } from "drizzle-orm";

import { wallets, walletTransactions } from "@/config";
import { AppError } from "@/core";
import type { DbOrTx } from "@/common/types/db.types";
import { DBService, dbServiceInstance } from "@/core";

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
}

export const walletServiceInstance = new WalletService(dbServiceInstance);
