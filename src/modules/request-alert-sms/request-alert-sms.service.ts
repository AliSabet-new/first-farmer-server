import { and, eq, inArray, isNull } from "drizzle-orm";

import { requestAlertSmsAccounts, requestAlertSmsLedger, users } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance, eventEmitterServiceInstance } from "@/core";
import { walletServiceInstance, WalletService } from "@modules/wallet/wallet.service";
import {
  RequestAlertSmsFlow,
  type AlertAccount,
  type AlertLedgerEntry,
  type RequestAlertSmsStore,
} from "@modules/request-alert-sms/request-alert-sms.flow";
import type { RequestAlertKind, RequestAlertPack } from "@modules/request-alert-sms/request-alert-sms.rules";

class DrizzleRequestAlertSmsStore implements RequestAlertSmsStore {
  constructor(readonly executor: DbOrTx) {}

  async listUsers(ids: number[]) {
    return this.executor
      .select({
        id: users.id,
        phone: users.phone,
        smsNotificationsEnabled: users.smsNotificationsEnabled,
      })
      .from(users)
      .where(and(inArray(users.id, ids), isNull(users.deletedAt)));
  }

  async findAccount(userId: number) {
    const [row] = await this.executor
      .select()
      .from(requestAlertSmsAccounts)
      .where(and(eq(requestAlertSmsAccounts.userId, userId), isNull(requestAlertSmsAccounts.deletedAt)))
      .limit(1);
    return row ? toAccount(row) : null;
  }

  async insertAccount(userId: number) {
    await this.executor.insert(requestAlertSmsAccounts).values({ userId });
    const [row] = await this.executor
      .select()
      .from(requestAlertSmsAccounts)
      .where(eq(requestAlertSmsAccounts.userId, userId))
      .limit(1);
    if (!row) throw new AppError("حساب پیامک ساخته نشد.", 500);
    return toAccount(row);
  }

  async updateAccount(id: number, patch: Partial<Pick<AlertAccount, "creditsRemaining" | "periodFreeUsed" | "periodStartedAt">>) {
    await this.executor.update(requestAlertSmsAccounts).set(patch).where(eq(requestAlertSmsAccounts.id, id));
    const [row] = await this.executor
      .select()
      .from(requestAlertSmsAccounts)
      .where(eq(requestAlertSmsAccounts.id, id))
      .limit(1);
    if (!row) throw new AppError("حساب پیامک یافت نشد.", 500);
    return toAccount(row);
  }

  async insertLedger(entry: AlertLedgerEntry) {
    await this.executor.insert(requestAlertSmsLedger).values({
      userId: entry.userId,
      delta: entry.delta,
      reason: entry.reason,
      alertKind: entry.alertKind ?? null,
      requestId: entry.requestId ?? null,
      description: entry.description ?? null,
    });
  }

  transaction<T>(run: (store: RequestAlertSmsStore) => Promise<T>): Promise<T> {
    return this.executor.transaction(async (tx) => run(new DrizzleRequestAlertSmsStore(tx)));
  }
}

function toAccount(row: typeof requestAlertSmsAccounts.$inferSelect): AlertAccount {
  return {
    id: row.id,
    userId: row.userId,
    creditsRemaining: row.creditsRemaining,
    periodFreeUsed: row.periodFreeUsed,
    periodStartedAt: row.periodStartedAt instanceof Date ? row.periodStartedAt : new Date(row.periodStartedAt),
  };
}

export class RequestAlertSmsService {
  private readonly flow: RequestAlertSmsFlow;

  constructor(db: DBService, wallet: WalletService) {
    const store = new DrizzleRequestAlertSmsStore(db.instance);
    this.flow = new RequestAlertSmsFlow(
      store,
      {
        getWallet: (userId) => wallet.getWallet(userId),
        purchase: async (userId, amount, description, txStore, options) => {
          if (!(txStore instanceof DrizzleRequestAlertSmsStore)) {
            throw new AppError("خرید بسته پیامک فقط داخل تراکنش پایگاه داده انجام می‌شود.", 500);
          }
          await wallet.purchase(userId, amount, description, txStore.executor, options);
        },
      },
      (payload) => eventEmitterServiceInstance.emit("sms.requestAlert", payload),
    );
  }

  getMyQuota(userId: number) {
    return this.flow.getMyQuota(userId);
  }

  notifyUsers(userIds: number[], input: { kind: RequestAlertKind; title: string; requestId?: number }) {
    return this.flow.notifyUsers(userIds, input);
  }

  purchasePack(userId: number, pack: RequestAlertPack) {
    return this.flow.purchasePack(userId, pack);
  }
}

export const requestAlertSmsServiceInstance = new RequestAlertSmsService(dbServiceInstance, walletServiceInstance);
