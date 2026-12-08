import { AppError } from "@/core/api/api-response";

import {
  REQUEST_ALERT_PERIOD_MS,
  requestAlertFreeQuota,
  requestAlertPackCatalog,
  requestAlertPackCredits,
  requestAlertPackFeeToman,
  requestAlertSmsReady,
  type RequestAlertKind,
  type RequestAlertPack,
} from "@modules/request-alert-sms/request-alert-sms.rules";

export type AlertAccount = {
  id: number;
  userId: number;
  creditsRemaining: number;
  periodFreeUsed: number;
  periodStartedAt: Date;
};

export type AlertLedgerReason = "FREE_QUOTA" | "SEND" | "PACK_PURCHASE";

export type AlertLedgerEntry = {
  userId: number;
  delta: number;
  reason: AlertLedgerReason;
  alertKind?: "SUPPLY" | "SERVICE" | null;
  requestId?: number | null;
  description?: string | null;
};

export type AlertUserRow = {
  id: number;
  phone: string | null;
  smsNotificationsEnabled: boolean;
};

export interface RequestAlertSmsStore {
  listUsers(ids: number[]): Promise<AlertUserRow[]>;
  findAccount(userId: number): Promise<AlertAccount | null>;
  insertAccount(userId: number): Promise<AlertAccount>;
  updateAccount(
    id: number,
    patch: Partial<Pick<AlertAccount, "creditsRemaining" | "periodFreeUsed" | "periodStartedAt">>,
  ): Promise<AlertAccount>;
  insertLedger(entry: AlertLedgerEntry): Promise<void>;
  transaction<T>(run: (store: RequestAlertSmsStore) => Promise<T>): Promise<T>;
}

export type AlertSmsPayload = { phone: string; title: string; kind: RequestAlertKind };

export type AlertWallet = {
  getWallet(userId: number): Promise<{ availableForPromo: number }>;
  purchase(
    userId: number,
    amount: number,
    description: string,
    store: RequestAlertSmsStore,
    options: {
      allowCredit: true;
      spendProfile: "promo";
      referenceType: string;
      referenceId: number;
      referenceCode: string;
    },
  ): Promise<void>;
};

export class RequestAlertSmsFlow {
  constructor(
    private readonly store: RequestAlertSmsStore,
    private readonly wallet: AlertWallet,
    private readonly emit: (payload: AlertSmsPayload) => void,
  ) {}

  async getMyQuota(userId: number) {
    const account = await this.getOrCreateAccount(userId);
    const freeLimit = requestAlertFreeQuota();
    const freeRemaining = Math.max(0, freeLimit - account.periodFreeUsed);
    return {
      enabled: requestAlertSmsReady("supply") || requestAlertSmsReady("service"),
      supplyReady: requestAlertSmsReady("supply"),
      serviceReady: requestAlertSmsReady("service"),
      freeLimit,
      freeRemaining,
      creditsRemaining: account.creditsRemaining,
      periodStartedAt: account.periodStartedAt,
      packs: requestAlertPackCatalog(),
    };
  }

  /**
   * After the in-app notification. No-ops while the feature or pattern is off,
   * and never throws back into request creation.
   */
  async notifyUsers(
    userIds: number[],
    input: { kind: RequestAlertKind; title: string; requestId?: number },
  ) {
    if (!requestAlertSmsReady(input.kind)) return;
    const ids = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))];
    if (!ids.length) return;

    try {
      const rows = await this.store.listUsers(ids);
      for (const row of rows) {
        if (!row.smsNotificationsEnabled) continue;
        const phone = row.phone?.trim();
        if (!phone) continue;
        const consumed = await this.tryConsume(row.id, input);
        if (!consumed) continue;
        this.emit({ phone, title: input.title, kind: input.kind });
      }
    } catch (error) {
      console.error("[SMS] request alert queue failed", error instanceof Error ? error.message : error);
    }
  }

  async purchasePack(userId: number, pack: RequestAlertPack) {
    const credits = requestAlertPackCredits(pack);
    const amount = requestAlertPackFeeToman(pack);
    if (amount == null) {
      throw new AppError("قیمت بسته پیامک هنوز تنظیم نشده است.", 400);
    }

    const wallet = await this.wallet.getWallet(userId);
    if (Math.round(wallet.availableForPromo) < amount) {
      throw new AppError("موجودی کیف پول برای خرید بسته پیامک کافی نیست.", 402);
    }

    return this.store.transaction(async (tx) => {
      await this.wallet.purchase(userId, amount, `بسته پیامک درخواست (${credits})`, tx, {
        allowCredit: true,
        spendProfile: "promo",
        referenceType: "REQUEST_ALERT_SMS",
        referenceId: userId,
        referenceCode: `REQUEST-ALERT-${pack}-${userId}`,
      });

      const account = await this.getOrCreateAccount(userId, tx);
      const saved = await tx.updateAccount(account.id, { creditsRemaining: account.creditsRemaining + credits });
      await tx.insertLedger({
        userId,
        delta: credits,
        reason: "PACK_PURCHASE",
        description: `خرید بسته ${pack}`,
      });

      return {
        outcome: "WALLET_PAID" as const,
        pack,
        creditsAdded: credits,
        creditsRemaining: saved.creditsRemaining,
        amount,
      };
    });
  }

  private async tryConsume(
    userId: number,
    input: { kind: RequestAlertKind; requestId?: number },
    store: RequestAlertSmsStore = this.store,
  ): Promise<boolean> {
    const account = await this.getOrCreateAccount(userId, store);
    const freeLimit = requestAlertFreeQuota();
    const alertKind = input.kind === "supply" ? "SUPPLY" : "SERVICE";

    if (account.periodFreeUsed < freeLimit) {
      await store.updateAccount(account.id, { periodFreeUsed: account.periodFreeUsed + 1 });
      await store.insertLedger({
        userId,
        delta: -1,
        reason: "FREE_QUOTA",
        alertKind,
        requestId: input.requestId ?? null,
        description: "پیامک درخواست جدید",
      });
      return true;
    }

    if (account.creditsRemaining > 0) {
      await store.updateAccount(account.id, { creditsRemaining: account.creditsRemaining - 1 });
      await store.insertLedger({
        userId,
        delta: -1,
        reason: "SEND",
        alertKind,
        requestId: input.requestId ?? null,
        description: "پیامک درخواست جدید",
      });
      return true;
    }

    return false;
  }

  private async getOrCreateAccount(userId: number, store: RequestAlertSmsStore = this.store) {
    const existing = await store.findAccount(userId);
    const account = existing ?? (await store.insertAccount(userId));
    return this.maybeResetPeriod(account, store);
  }

  private async maybeResetPeriod(account: AlertAccount, store: RequestAlertSmsStore) {
    const started = account.periodStartedAt instanceof Date ? account.periodStartedAt : new Date(account.periodStartedAt);
    if (Date.now() - started.getTime() < REQUEST_ALERT_PERIOD_MS) return account;
    return store.updateAccount(account.id, { periodFreeUsed: 0, periodStartedAt: new Date() });
  }
}
