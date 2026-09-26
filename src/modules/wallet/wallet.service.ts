import { and, count, desc, eq, sql } from "drizzle-orm";

import { walletHolds, wallets, walletTransactions } from "@/config";
import type { WalletHoldReason, WalletLockReason } from "@/config/schema/enums";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";

const TRANSACTION_SELECT = {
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
  holdId: walletTransactions.holdId,
  description: walletTransactions.description,
  processedAt: walletTransactions.processedAt,
  createdAt: walletTransactions.createdAt,
};

const HOLD_SELECT = {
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
};

/** Max single top-up (safety cap): 500,000,000 تومان. */
const MAX_DEPOSIT_AMOUNT = 500_000_000;

type WalletRow = typeof wallets.$inferSelect;

type ListTransactionsQuery = {
  page: number;
  limit: number;
  type?: (typeof walletTransactions.$inferSelect)["type"];
};

type ListHoldsQuery = {
  page: number;
  limit: number;
  status?: (typeof walletHolds.$inferSelect)["status"];
};

export type WalletView = {
  id: number;
  /** Cash balance (shopping / withdrawable when positive). */
  balance: number;
  /** Promo / referral bonus — ads & upgrades only, never shopping. */
  bonusBalance: number;
  creditLimit: number;
  balanceHeld: number;
  availableCredit: number;
  /** Cash + credit (shopping / escrow shortfall checks). */
  availableToSpend: number;
  /** Bonus + cash + credit (listing / supply promo purchases). */
  availableForPromo: number;
  debt: number;
  withdrawable: number;
  currencyCode: string;
  isLocked: boolean;
  lockReason: WalletLockReason | null;
  lockedAt: Date | null;
};

type MoneyMoveOptions = {
  referenceCode?: string;
  referenceType?: string;
  referenceId?: string | number;
  tx?: DbOrTx;
};

type PurchaseOptions = {
  allowCredit?: boolean;
  /** `promo` = debit bonus first, then cash. Default `cash` = cash only. */
  spendProfile?: "cash" | "promo";
  referenceCode?: string;
  referenceType?: string;
  referenceId?: string | number;
};

type HoldInput = {
  amount: number;
  reason: WalletHoldReason;
  description?: string;
  referenceType?: string;
  referenceId?: string | number;
  tx?: DbOrTx;
};

type HoldResolveInput = {
  holdId: number;
  description?: string;
  beneficiaryUserId?: number;
  tx?: DbOrTx;
};

const toMoney = (value: string | number | null | undefined) => {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

const refId = (value: string | number | undefined) => (value == null ? undefined : String(value));

const serializeWallet = (wallet: WalletRow): WalletView => {
  const balance = toMoney(wallet.balance);
  const bonusBalance = Math.max(0, toMoney(wallet.bonusBalance));
  const creditLimit = Math.max(0, toMoney(wallet.creditLimit));
  const balanceHeld = Math.max(0, toMoney(wallet.balanceHeld));
  const availableToSpend = roundMoney(balance + creditLimit);
  const availableForPromo = roundMoney(bonusBalance + balance + creditLimit);
  const availableCredit = Math.max(0, roundMoney(creditLimit + Math.min(balance, 0)));
  const debt = balance < 0 ? roundMoney(-balance) : 0;

  return {
    id: wallet.id,
    balance,
    bonusBalance,
    creditLimit,
    balanceHeld,
    availableCredit,
    availableToSpend: Math.max(0, availableToSpend),
    availableForPromo: Math.max(0, availableForPromo),
    debt,
    withdrawable: Math.max(0, balance),
    currencyCode: wallet.currencyCode,
    isLocked: Boolean(wallet.isLocked),
    lockReason: (wallet.lockReason as WalletLockReason | null) ?? null,
    lockedAt: wallet.lockedAt ?? null,
  };
};

export class WalletService {
  constructor(private readonly db: DBService) {}

  async findOrCreate(userId: number, tx: DbOrTx = this.db.instance) {
    const [existing] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
    if (existing) return existing;

    await tx.insert(wallets).values({
      userId,
      balance: "0",
      bonusBalance: "0",
      creditLimit: "0",
      balanceHeld: "0",
      currencyCode: "IRR",
    });
    const [created] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
    if (!created) throw new AppError("ایجاد کیف پول ناموفق بود.", 500);
    return created;
  }

  async getBalance(userId: number) {
    return toMoney((await this.findOrCreate(userId)).balance);
  }

  async getWallet(userId: number): Promise<WalletView> {
    return serializeWallet(await this.findOrCreate(userId));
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
      data: rows.map((row) => ({
        ...row,
        amount: toMoney(row.amount),
        balanceAfter: row.balanceAfter == null ? null : toMoney(row.balanceAfter),
        bonusAfter: row.bonusAfter == null ? null : toMoney(row.bonusAfter),
        heldAfter: row.heldAfter == null ? null : toMoney(row.heldAfter),
      })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listHolds(userId: number, query: ListHoldsQuery) {
    const wallet = await this.findOrCreate(userId);
    const { page, limit, status } = query;
    const where = and(
      eq(walletHolds.walletId, wallet.id),
      status ? eq(walletHolds.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(HOLD_SELECT)
        .from(walletHolds)
        .where(where)
        .orderBy(desc(walletHolds.createdAt), desc(walletHolds.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(walletHolds).where(where),
    ]);

    return {
      data: rows.map((row) => ({ ...row, amount: toMoney(row.amount) })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  /**
   * Top-up. Allowed even when locked so users can clear CREDIT_LIMIT debt.
   * Auto-unlocks CREDIT_LIMIT locks once balance is within limit again.
   */
  async deposit(userId: number, amount: number, description?: string, options?: MoneyMoveOptions) {
    if (amount <= 0) throw new AppError("مبلغ شارژ نامعتبر است.", 400);
    if (amount > MAX_DEPOSIT_AMOUNT) throw new AppError("مبلغ شارژ بیش از حد مجاز است.", 400);

    const run = async (tx: DbOrTx) => {
      const wallet = await this.lockWalletRow(userId, tx);

      if (options?.referenceCode) {
        const [existing] = await tx
          .select({ id: walletTransactions.id })
          .from(walletTransactions)
          .where(eq(walletTransactions.referenceCode, options.referenceCode))
          .limit(1);
        if (existing) {
          return { ...serializeWallet(wallet), deposited: 0, duplicate: true as const };
        }
      }

      const now = new Date();
      const nextBalance = roundMoney(toMoney(wallet.balance) + amount);
      const held = toMoney(wallet.balanceHeld);
      const bonus = Math.max(0, toMoney(wallet.bonusBalance));
      const unlockPatch = this.creditLimitUnlockPatch(wallet, nextBalance);

      await tx
        .update(wallets)
        .set({ balance: nextBalance.toFixed(2), updatedAt: now, ...unlockPatch })
        .where(eq(wallets.id, wallet.id));

      const [inserted] = await tx
        .insert(walletTransactions)
        .values({
          walletId: wallet.id,
          type: "DEPOSIT",
          status: "COMPLETED",
          amount: amount.toFixed(2),
          balanceAfter: nextBalance.toFixed(2),
          bonusAfter: bonus.toFixed(2),
          heldAfter: held.toFixed(2),
          referenceCode: options?.referenceCode || `TOPUP-${now.getTime()}`,
          referenceType: options?.referenceType ?? null,
          referenceId: refId(options?.referenceId) ?? null,
          description: description?.trim() || "شارژ کیف پول",
          processedAt: now,
        })
        .$returningId();

      const [transaction] = await tx
        .select(TRANSACTION_SELECT)
        .from(walletTransactions)
        .where(eq(walletTransactions.id, inserted.id))
        .limit(1);

      const [updated] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).limit(1);
      return {
        ...serializeWallet(updated!),
        deposited: amount,
        transaction,
        duplicate: false as const,
      };
    };

    if (options?.tx) return run(options.tx);
    return this.db.instance.transaction(run);
  }

  /**
   * Platform fee / promotion spend.
   * Default spendProfile=cash: debit cash only (shopping / accept fees).
   * spendProfile=promo: debit bonus first, then cash (ads / upgrades).
   * Default allowCredit=true: cash may go negative down to -creditLimit.
   * Escrow must use hold() — bonus and credit cannot fund deal money.
   */
  async purchase(
    userId: number,
    amount: number,
    description: string,
    tx: DbOrTx = this.db.instance,
    options?: PurchaseOptions,
  ) {
    if (amount <= 0) throw new AppError("مبلغ پرداخت نامعتبر است.", 400);
    const allowCredit = options?.allowCredit !== false;
    const spendProfile = options?.spendProfile ?? "cash";

    const run = async (db: DbOrTx) => {
      const wallet = await this.lockWalletRow(userId, db);
      this.assertNotHardLocked(wallet);

      const balance = toMoney(wallet.balance);
      const bonusBalance = Math.max(0, toMoney(wallet.bonusBalance));
      const creditLimit = Math.max(0, toMoney(wallet.creditLimit));
      const floor = allowCredit ? -creditLimit : 0;

      let fromBonus = 0;
      let fromCash = amount;
      if (spendProfile === "promo") {
        fromBonus = Math.min(bonusBalance, amount);
        fromCash = roundMoney(amount - fromBonus);
      }

      const nextBonus = roundMoney(bonusBalance - fromBonus);
      const nextBalance = roundMoney(balance - fromCash);

      if (nextBalance < floor - 1e-9) {
        const available =
          spendProfile === "promo"
            ? roundMoney(bonusBalance + balance - floor)
            : roundMoney(balance - floor);
        throw new AppError("موجودی کیف پول کافی نیست.", 402, {
          balance,
          bonusBalance,
          creditLimit,
          availableToSpend: available,
          required: amount,
          shortfall: roundMoney(amount - available),
          allowCredit,
          spendProfile,
        });
      }

      const held = toMoney(wallet.balanceHeld);
      const now = new Date();
      const lockPatch = this.autoLockPatch(wallet, nextBalance, creditLimit);

      await db
        .update(wallets)
        .set({
          balance: nextBalance.toFixed(2),
          bonusBalance: nextBonus.toFixed(2),
          updatedAt: now,
          ...lockPatch,
        })
        .where(eq(wallets.id, wallet.id));

      await db.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "PURCHASE",
        status: "COMPLETED",
        amount: amount.toFixed(2),
        balanceAfter: nextBalance.toFixed(2),
        bonusAfter: nextBonus.toFixed(2),
        heldAfter: held.toFixed(2),
        referenceCode: options?.referenceCode ?? null,
        referenceType: options?.referenceType ?? null,
        referenceId: refId(options?.referenceId) ?? null,
        description,
        processedAt: now,
      });

      return {
        balance: nextBalance,
        bonusBalance: nextBonus,
        spent: amount,
        fromBonus,
        fromCash,
        creditLimit,
        isLocked: Boolean(lockPatch.isLocked ?? wallet.isLocked),
      };
    };

    if (tx === this.db.instance) return this.db.instance.transaction(run);
    return run(tx);
  }

  /**
   * Credit non-withdrawable promo bonus (referrals, campaigns).
   * Idempotent when `referenceCode` is provided.
   */
  async creditBonus(
    userId: number,
    amount: number,
    description: string,
    options?: MoneyMoveOptions,
  ) {
    if (amount <= 0) throw new AppError("مبلغ اعتبار نامعتبر است.", 400);

    const run = async (tx: DbOrTx) => {
      const wallet = await this.lockWalletRow(userId, tx);

      if (options?.referenceCode) {
        const [existing] = await tx
          .select({ id: walletTransactions.id })
          .from(walletTransactions)
          .where(eq(walletTransactions.referenceCode, options.referenceCode))
          .limit(1);
        if (existing) {
          return { ...serializeWallet(wallet), credited: 0, duplicate: true as const };
        }
      }

      const now = new Date();
      const balance = toMoney(wallet.balance);
      const held = toMoney(wallet.balanceHeld);
      const nextBonus = roundMoney(Math.max(0, toMoney(wallet.bonusBalance)) + amount);

      await tx
        .update(wallets)
        .set({ bonusBalance: nextBonus.toFixed(2), updatedAt: now })
        .where(eq(wallets.id, wallet.id));

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "BONUS_CREDIT",
        status: "COMPLETED",
        amount: amount.toFixed(2),
        balanceAfter: balance.toFixed(2),
        bonusAfter: nextBonus.toFixed(2),
        heldAfter: held.toFixed(2),
        referenceCode: options?.referenceCode ?? null,
        referenceType: options?.referenceType ?? "REFERRAL_BONUS",
        referenceId: refId(options?.referenceId) ?? null,
        description: description.trim() || "اعتبار هدیه",
        processedAt: now,
      });

      const [updated] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).limit(1);
      return { ...serializeWallet(updated!), credited: amount, duplicate: false as const };
    };

    if (options?.tx) return run(options.tx);
    return this.db.instance.transaction(run);
  }

  /** Move prepaid funds into escrow. Requires positive balance (no credit for escrow). */
  async hold(userId: number, input: HoldInput) {
    const amount = roundMoney(input.amount);
    if (!(amount > 0)) throw new AppError("مبلغ امانت نامعتبر است.", 400);

    const run = async (tx: DbOrTx) => {
      const wallet = await this.lockWalletRow(userId, tx);
      this.assertNotHardLocked(wallet);

      const balance = toMoney(wallet.balance);
      if (balance < amount) {
        throw new AppError("برای امانت‌گذاری، موجودی نقدی کیف پول کافی نیست.", 402, {
          balance,
          required: amount,
          shortfall: roundMoney(amount - balance),
        });
      }

      const nextBalance = roundMoney(balance - amount);
      const nextHeld = roundMoney(toMoney(wallet.balanceHeld) + amount);
      const now = new Date();

      const [holdInserted] = await tx
        .insert(walletHolds)
        .values({
          walletId: wallet.id,
          userId,
          amount: amount.toFixed(2),
          reason: input.reason,
          status: "ACTIVE",
          referenceType: input.referenceType ?? null,
          referenceId: refId(input.referenceId) ?? null,
          description: input.description?.trim() || null,
        })
        .$returningId();

      await tx
        .update(wallets)
        .set({
          balance: nextBalance.toFixed(2),
          balanceHeld: nextHeld.toFixed(2),
          updatedAt: now,
        })
        .where(eq(wallets.id, wallet.id));

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "HOLD",
        status: "COMPLETED",
        amount: amount.toFixed(2),
        balanceAfter: nextBalance.toFixed(2),
        bonusAfter: Math.max(0, toMoney(wallet.bonusBalance)).toFixed(2),
        heldAfter: nextHeld.toFixed(2),
        holdId: holdInserted.id,
        referenceType: input.referenceType ?? null,
        referenceId: refId(input.referenceId) ?? null,
        description: input.description?.trim() || `امانت ${input.reason}`,
        processedAt: now,
      });

      const [hold] = await tx.select(HOLD_SELECT).from(walletHolds).where(eq(walletHolds.id, holdInserted.id)).limit(1);
      return {
        hold: hold ? { ...hold, amount: toMoney(hold.amount) } : { id: holdInserted.id, amount },
        balance: nextBalance,
        balanceHeld: nextHeld,
      };
    };

    if (input.tx) return run(input.tx);
    return this.db.instance.transaction(run);
  }

  async releaseHold(userId: number, input: HoldResolveInput) {
    const run = async (tx: DbOrTx) => {
      const wallet = await this.lockWalletRow(userId, tx);
      const hold = await this.requireActiveHold(tx, userId, input.holdId);
      const amount = toMoney(hold.amount);
      const held = toMoney(wallet.balanceHeld);
      if (held + 1e-9 < amount) {
        throw new AppError("موجودی امانی کیف پول با رکورد امانت هم‌خوان نیست.", 409);
      }

      const nextBalance = roundMoney(toMoney(wallet.balance) + amount);
      const nextHeld = roundMoney(held - amount);
      const now = new Date();
      const unlockPatch = this.creditLimitUnlockPatch(wallet, nextBalance);

      await tx
        .update(walletHolds)
        .set({ status: "RELEASED", releasedAt: now, updatedAt: now })
        .where(eq(walletHolds.id, hold.id));

      await tx
        .update(wallets)
        .set({
          balance: nextBalance.toFixed(2),
          balanceHeld: nextHeld.toFixed(2),
          updatedAt: now,
          ...unlockPatch,
        })
        .where(eq(wallets.id, wallet.id));

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "RELEASE",
        status: "COMPLETED",
        amount: amount.toFixed(2),
        balanceAfter: nextBalance.toFixed(2),
        bonusAfter: Math.max(0, toMoney(wallet.bonusBalance)).toFixed(2),
        heldAfter: nextHeld.toFixed(2),
        holdId: hold.id,
        referenceType: hold.referenceType,
        referenceId: hold.referenceId,
        description: input.description?.trim() || "آزادسازی وجه امانی",
        processedAt: now,
      });

      return { holdId: hold.id, released: amount, balance: nextBalance, balanceHeld: nextHeld };
    };

    if (input.tx) return run(input.tx);
    return this.db.instance.transaction(run);
  }

  /** Consume held funds; optionally credit beneficiary (refund / compensation). */
  async forfeitHold(userId: number, input: HoldResolveInput) {
    const run = async (tx: DbOrTx) => {
      const wallet = await this.lockWalletRow(userId, tx);
      const hold = await this.requireActiveHold(tx, userId, input.holdId);
      const amount = toMoney(hold.amount);
      const held = toMoney(wallet.balanceHeld);
      if (held + 1e-9 < amount) {
        throw new AppError("موجودی امانی کیف پول با رکورد امانت هم‌خوان نیست.", 409);
      }

      const nextHeld = roundMoney(held - amount);
      const now = new Date();

      await tx
        .update(walletHolds)
        .set({ status: "FORFEITED", forfeitedAt: now, updatedAt: now })
        .where(eq(walletHolds.id, hold.id));

      await tx
        .update(wallets)
        .set({ balanceHeld: nextHeld.toFixed(2), updatedAt: now })
        .where(eq(wallets.id, wallet.id));

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "FORFEIT",
        status: "COMPLETED",
        amount: amount.toFixed(2),
        balanceAfter: toMoney(wallet.balance).toFixed(2),
        bonusAfter: Math.max(0, toMoney(wallet.bonusBalance)).toFixed(2),
        heldAfter: nextHeld.toFixed(2),
        holdId: hold.id,
        referenceType: hold.referenceType,
        referenceId: hold.referenceId,
        description: input.description?.trim() || "ضبط وجه امانی",
        processedAt: now,
      });

      let beneficiary: Awaited<ReturnType<WalletService["deposit"]>> | null = null;
      if (input.beneficiaryUserId != null && input.beneficiaryUserId !== userId) {
        beneficiary = await this.deposit(
          input.beneficiaryUserId,
          amount,
          input.description?.trim() || "دریافت وجه ضبط‌شده امانی",
          {
            tx,
            referenceType: hold.referenceType ?? "WALLET_FORFEIT",
            referenceId: hold.id,
            referenceCode: `FORFEIT-${hold.id}-${input.beneficiaryUserId}`,
          },
        );
      }

      return { holdId: hold.id, forfeited: amount, balanceHeld: nextHeld, beneficiary };
    };

    if (input.tx) return run(input.tx);
    return this.db.instance.transaction(run);
  }

  /** Credit spendable balance as REFUND (not a gateway top-up). */
  async refund(userId: number, amount: number, description: string, options?: MoneyMoveOptions) {
    if (amount <= 0) throw new AppError("مبلغ بازگشت نامعتبر است.", 400);

    const run = async (tx: DbOrTx) => {
      const wallet = await this.lockWalletRow(userId, tx);

      if (options?.referenceCode) {
        const [existing] = await tx
          .select({ id: walletTransactions.id })
          .from(walletTransactions)
          .where(eq(walletTransactions.referenceCode, options.referenceCode))
          .limit(1);
        if (existing) {
          return { ...serializeWallet(wallet), refunded: 0, duplicate: true as const };
        }
      }

      const now = new Date();
      const nextBalance = roundMoney(toMoney(wallet.balance) + amount);
      const held = toMoney(wallet.balanceHeld);
      const unlockPatch = this.creditLimitUnlockPatch(wallet, nextBalance);

      await tx
        .update(wallets)
        .set({ balance: nextBalance.toFixed(2), updatedAt: now, ...unlockPatch })
        .where(eq(wallets.id, wallet.id));

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "REFUND",
        status: "COMPLETED",
        amount: amount.toFixed(2),
        balanceAfter: nextBalance.toFixed(2),
        bonusAfter: Math.max(0, toMoney(wallet.bonusBalance)).toFixed(2),
        heldAfter: held.toFixed(2),
        referenceCode: options?.referenceCode ?? `REFUND-${now.getTime()}`,
        referenceType: options?.referenceType ?? null,
        referenceId: refId(options?.referenceId) ?? null,
        description: description.trim() || "بازگشت وجه به کیف پول",
        processedAt: now,
      });

      const [updated] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).limit(1);
      return { ...serializeWallet(updated!), refunded: amount, duplicate: false as const };
    };

    if (options?.tx) return run(options.tx);
    return this.db.instance.transaction(run);
  }

  /** Credit spendable balance (contract payout to supplier). */
  async payout(userId: number, amount: number, description: string, options?: MoneyMoveOptions) {
    if (amount <= 0) throw new AppError("مبلغ واریز نامعتبر است.", 400);

    const run = async (tx: DbOrTx) => {
      const wallet = await this.lockWalletRow(userId, tx);

      if (options?.referenceCode) {
        const [existing] = await tx
          .select({ id: walletTransactions.id })
          .from(walletTransactions)
          .where(eq(walletTransactions.referenceCode, options.referenceCode))
          .limit(1);
        if (existing) {
          return { ...serializeWallet(wallet), paid: 0, duplicate: true as const };
        }
      }

      const now = new Date();
      const nextBalance = roundMoney(toMoney(wallet.balance) + amount);
      const held = toMoney(wallet.balanceHeld);
      const unlockPatch = this.creditLimitUnlockPatch(wallet, nextBalance);

      await tx
        .update(wallets)
        .set({ balance: nextBalance.toFixed(2), updatedAt: now, ...unlockPatch })
        .where(eq(wallets.id, wallet.id));

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "PAYOUT",
        status: "COMPLETED",
        amount: amount.toFixed(2),
        balanceAfter: nextBalance.toFixed(2),
        bonusAfter: Math.max(0, toMoney(wallet.bonusBalance)).toFixed(2),
        heldAfter: held.toFixed(2),
        referenceCode: options?.referenceCode ?? `PAYOUT-${now.getTime()}`,
        referenceType: options?.referenceType ?? null,
        referenceId: refId(options?.referenceId) ?? null,
        description: description.trim() || "واریز به کیف پول",
        processedAt: now,
      });

      const [updated] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).limit(1);
      return { ...serializeWallet(updated!), paid: amount, duplicate: false as const };
    };

    if (options?.tx) return run(options.tx);
    return this.db.instance.transaction(run);
  }

  async setCreditLimit(userId: number, creditLimit: number, description?: string) {
    if (!Number.isFinite(creditLimit) || creditLimit < 0) {
      throw new AppError("سقف اعتبار نامعتبر است.", 400);
    }

    return this.db.instance.transaction(async (tx) => {
      const wallet = await this.lockWalletRow(userId, tx);
      const now = new Date();
      const balance = toMoney(wallet.balance);
      const nextLimit = roundMoney(creditLimit);
      const patched = { ...wallet, creditLimit: nextLimit.toFixed(2) };
      const lockPatch = this.autoLockPatch(patched, balance, nextLimit);
      const unlockIfOk = this.creditLimitUnlockPatch(patched, balance);

      await tx
        .update(wallets)
        .set({
          creditLimit: nextLimit.toFixed(2),
          updatedAt: now,
          ...(lockPatch.isLocked ? lockPatch : unlockIfOk),
        })
        .where(eq(wallets.id, wallet.id));

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "ADJUSTMENT",
        status: "COMPLETED",
        amount: "0.00",
        balanceAfter: balance.toFixed(2),
        bonusAfter: Math.max(0, toMoney(wallet.bonusBalance)).toFixed(2),
        heldAfter: toMoney(wallet.balanceHeld).toFixed(2),
        description: description?.trim() || `تنظیم سقف اعتبار به ${nextLimit}`,
        processedAt: now,
      });

      const [updated] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).limit(1);
      return serializeWallet(updated!);
    });
  }

  async setLocked(
    userId: number,
    locked: boolean,
    reason: WalletLockReason = "ADMIN",
    description?: string,
  ) {
    return this.db.instance.transaction(async (tx) => {
      const wallet = await this.lockWalletRow(userId, tx);
      const now = new Date();

      await tx
        .update(wallets)
        .set({
          isLocked: locked,
          lockReason: locked ? reason : null,
          lockedAt: locked ? now : null,
          updatedAt: now,
        })
        .where(eq(wallets.id, wallet.id));

      await tx.insert(walletTransactions).values({
        walletId: wallet.id,
        type: "ADJUSTMENT",
        status: "COMPLETED",
        amount: "0.00",
        balanceAfter: toMoney(wallet.balance).toFixed(2),
        bonusAfter: Math.max(0, toMoney(wallet.bonusBalance)).toFixed(2),
        heldAfter: toMoney(wallet.balanceHeld).toFixed(2),
        description:
          description?.trim() || (locked ? `قفل کیف پول (${reason})` : "باز کردن قفل کیف پول"),
        processedAt: now,
      });

      const [updated] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).limit(1);
      return serializeWallet(updated!);
    });
  }

  async adminAdjust(userId: number, input: {
    amount: number;
    direction: "credit" | "debit";
    description?: string;
    allowCredit?: boolean;
  }) {
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError("مبلغ باید بیشتر از صفر باشد.", 400);
    }

    if (input.direction === "credit") {
      return this.deposit(userId, amount, input.description?.trim() || "تنظیم کیف پول توسط ادمین");
    }

    return this.db.instance.transaction(async (tx) => {
      const wallet = await this.lockWalletRow(userId, tx);
      const balance = toMoney(wallet.balance);
      const creditLimit = Math.max(0, toMoney(wallet.creditLimit));
      const allowCredit = Boolean(input.allowCredit);
      const floor = allowCredit ? -creditLimit : 0;
      const nextBalance = roundMoney(balance - amount);

      if (nextBalance < floor - 1e-9) {
        throw new AppError("موجودی کیف پول کافی نیست.", 402, {
          balance,
          creditLimit,
          required: amount,
          shortfall: roundMoney(amount - (balance - floor)),
        });
      }

      const held = toMoney(wallet.balanceHeld);
      const now = new Date();
      const lockPatch = this.autoLockPatch(wallet, nextBalance, creditLimit);

      await tx
        .update(wallets)
        .set({ balance: nextBalance.toFixed(2), updatedAt: now, ...lockPatch })
        .where(eq(wallets.id, wallet.id));

      const [inserted] = await tx
        .insert(walletTransactions)
        .values({
          walletId: wallet.id,
          type: "WITHDRAW",
          status: "COMPLETED",
          amount: amount.toFixed(2),
          balanceAfter: nextBalance.toFixed(2),
          bonusAfter: Math.max(0, toMoney(wallet.bonusBalance)).toFixed(2),
          heldAfter: held.toFixed(2),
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

      const [updated] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).limit(1);
      return { ...serializeWallet(updated!), withdrawn: amount, transaction };
    });
  }

  private async lockWalletRow(userId: number, tx: DbOrTx) {
    const wallet = await this.findOrCreate(userId, tx);
    await tx.execute(sql`SELECT id FROM wallets WHERE id = ${wallet.id} FOR UPDATE`);
    const [locked] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).limit(1);
    if (!locked) throw new AppError("کیف پول یافت نشد.", 404);
    return locked;
  }

  private assertNotHardLocked(wallet: WalletRow) {
    if (!wallet.isLocked) return;
    throw new AppError("کیف پول قفل است.", 403, {
      lockReason: wallet.lockReason ?? "ADMIN",
      lockedAt: wallet.lockedAt,
    });
  }

  private autoLockPatch(wallet: WalletRow, nextBalance: number, creditLimit: number) {
    if (nextBalance >= -creditLimit - 1e-9) return {} as Partial<WalletRow>;
    if (wallet.isLocked && wallet.lockReason && wallet.lockReason !== "CREDIT_LIMIT") {
      return {} as Partial<WalletRow>;
    }
    return {
      isLocked: true,
      lockReason: "CREDIT_LIMIT" as const,
      lockedAt: new Date(),
    };
  }

  private creditLimitUnlockPatch(wallet: WalletRow, nextBalance: number) {
    const creditLimit = Math.max(0, toMoney(wallet.creditLimit));
    if (!wallet.isLocked) return {} as Partial<WalletRow>;
    if (wallet.lockReason && wallet.lockReason !== "CREDIT_LIMIT") return {} as Partial<WalletRow>;
    if (nextBalance < -creditLimit - 1e-9) return {} as Partial<WalletRow>;
    return { isLocked: false, lockReason: null, lockedAt: null };
  }

  private async requireActiveHold(tx: DbOrTx, userId: number, holdId: number) {
    const [hold] = await tx
      .select()
      .from(walletHolds)
      .where(and(eq(walletHolds.id, holdId), eq(walletHolds.userId, userId)))
      .limit(1);
    if (!hold) throw new AppError("امانت یافت نشد.", 404);
    if (hold.status !== "ACTIVE") throw new AppError("این امانت قابل تغییر نیست.", 409);
    return hold;
  }
}

export const walletServiceInstance = new WalletService(dbServiceInstance);
