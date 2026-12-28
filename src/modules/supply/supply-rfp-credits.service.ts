import { and, eq, isNull } from "drizzle-orm";

import { businessProfiles, supplierRfpCreditAccounts, supplierRfpCreditLedger } from "@/config";
import type { BusinessKind } from "@/config/schema/enums";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { businessServiceInstance } from "@modules/business/business.service";
import { paymentServiceInstance } from "@modules/payment/payment.service";
import { requirePaymentGateway } from "@modules/payment/payment-gateway";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import type { SupplyMarketplaceSettings } from "@modules/platform-settings/platform-settings.registry";
import { SUPPLY_PHASE1_MONEY_KINDS } from "@modules/supply/supply-promotion.service";
import type { SupplierRfpPackMetadata, SupplyRfpPackPurchaseType } from "@modules/supply/supply-promotion.dto";
import { walletServiceInstance, WalletService } from "@modules/wallet/wallet.service";

const PERIOD_MS = 30 * 24 * 60 * 60 * 1000;

const PACK_CREDITS: Record<SupplyRfpPackPurchaseType["pack"], number> = {
  PACK_20: 20,
  PACK_50: 50,
  PACK_100: 100,
};

function freeQuotaForTrust(trustLevel: number, settings: SupplyMarketplaceSettings): number {
  if (trustLevel >= 3) return settings.quota.freeViewsGold;
  if (trustLevel >= 2) return settings.quota.freeViewsGreen;
  return settings.quota.freeViewsBase;
}

function assertPhase1MoneyKind(kind: BusinessKind) {
  if (!SUPPLY_PHASE1_MONEY_KINDS.includes(kind)) {
    throw new AppError("بسته‌های سهمیه فعلاً فقط برای تأمین محصول فعال است.", 501);
  }
}

function packReturnPath(businessId: number, kind: BusinessKind) {
  const params = new URLSearchParams({ kind, tab: "requests" });
  return `/profile/business/${businessId}?${params.toString()}`;
}

export class SupplyRfpCreditsService {
  constructor(
    private readonly db: DBService,
    private readonly wallet: WalletService,
  ) {}

  async getOrCreateAccount(businessId: number, db: DbOrTx = this.db.instance) {
    const [existing] = await db
      .select()
      .from(supplierRfpCreditAccounts)
      .where(and(eq(supplierRfpCreditAccounts.businessId, businessId), isNull(supplierRfpCreditAccounts.deletedAt)))
      .limit(1);

    if (existing) {
      return this.maybeResetPeriod(existing, db);
    }

    const [inserted] = await db.insert(supplierRfpCreditAccounts).values({ businessId }).$returningId();

    const [row] = await db
      .select()
      .from(supplierRfpCreditAccounts)
      .where(eq(supplierRfpCreditAccounts.id, inserted.id))
      .limit(1);
    return row!;
  }

  async getQuotaSummary(businessId: number, trustLevel: number, settings: SupplyMarketplaceSettings) {
    const account = await this.getOrCreateAccount(businessId);
    const freeLimit = freeQuotaForTrust(trustLevel, settings);
    const freeRemaining = Math.max(0, freeLimit - account.periodFreeUsed);
    return {
      freeLimit,
      freeUsed: account.periodFreeUsed,
      freeRemaining,
      purchasedRemaining: account.creditsRemaining,
      totalRemaining: freeRemaining + account.creditsRemaining,
      enforceQuota: settings.quota.enforceQuota,
    };
  }

  async getMyQuota(userId: number, kind: BusinessKind) {
    assertPhase1MoneyKind(kind);
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    await businessServiceInstance.requireActiveChild(kind, parent.id);

    const [business] = await this.db.instance
      .select({ trustLevel: businessProfiles.trustLevel })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, parent.id))
      .limit(1);

    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const summary = await this.getQuotaSummary(parent.id, business?.trustLevel ?? 1, settings);
    return {
      businessId: parent.id,
      ...summary,
      packs: {
        PACK_20: { credits: 20, feeToman: settings.rfpPacks.pack20FeeToman },
        PACK_50: { credits: 50, feeToman: settings.rfpPacks.pack50FeeToman },
        PACK_100: { credits: 100, feeToman: settings.rfpPacks.pack100FeeToman },
      },
    };
  }

  /**
   * Consume one OPEN RFP view credit when quota enforcement is on.
   * Returns false when no credits remain.
   */
  async tryConsumeView(
    businessId: number,
    kind: BusinessKind,
    requestId: number,
    trustLevel: number,
    settings: SupplyMarketplaceSettings,
  ): Promise<boolean> {
    if (!settings.quota.enforceQuota) return true;

    const account = await this.getOrCreateAccount(businessId);
    const freeLimit = freeQuotaForTrust(trustLevel, settings);
    const freeRemaining = Math.max(0, freeLimit - account.periodFreeUsed);

    if (freeRemaining > 0) {
      await this.db.instance
        .update(supplierRfpCreditAccounts)
        .set({ periodFreeUsed: account.periodFreeUsed + 1 })
        .where(eq(supplierRfpCreditAccounts.id, account.id));
      await this.db.instance.insert(supplierRfpCreditLedger).values({
        businessId,
        delta: -1,
        reason: "FREE_QUOTA",
        stackKind: kind,
        requestId,
        description: "مشاهده درخواست باز",
      });
      return true;
    }

    if (account.creditsRemaining > 0) {
      await this.db.instance
        .update(supplierRfpCreditAccounts)
        .set({ creditsRemaining: account.creditsRemaining - 1 })
        .where(eq(supplierRfpCreditAccounts.id, account.id));
      await this.db.instance.insert(supplierRfpCreditLedger).values({
        businessId,
        delta: -1,
        reason: "VIEW_CONSUME",
        stackKind: kind,
        requestId,
        description: "مشاهده درخواست باز",
      });
      return true;
    }

    return false;
  }

  async assertCanViewOpenRequest(
    businessId: number,
    kind: BusinessKind,
    requestId: number,
    trustLevel: number,
    settings: SupplyMarketplaceSettings,
  ) {
    const ok = await this.tryConsumeView(businessId, kind, requestId, trustLevel, settings);
    if (!ok) {
      throw new AppError("سهمیه مشاهده درخواست‌های باز تمام شده است.", 402);
    }
  }

  async purchasePack(
    userId: number,
    kind: BusinessKind,
    body: SupplyRfpPackPurchaseType,
    target?: string,
  ) {
    assertPhase1MoneyKind(kind);
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    await businessServiceInstance.requireActiveChild(kind, parent.id);

    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const credits = PACK_CREDITS[body.pack];
    const amount =
      body.pack === "PACK_20"
        ? Math.round(settings.rfpPacks.pack20FeeToman)
        : body.pack === "PACK_50"
          ? Math.round(settings.rfpPacks.pack50FeeToman)
          : Math.round(settings.rfpPacks.pack100FeeToman);

    if (amount <= 0) {
      return this.completePackPurchase(userId, kind, parent.id, body.pack, credits, 0);
    }

    requirePaymentGateway(target);
    const wallet = await this.wallet.getWallet(userId);
    const availableToSpend = Math.round(wallet.availableForPromo);
    if (availableToSpend >= amount) {
      return this.completePackPurchase(userId, kind, parent.id, body.pack, credits, amount);
    }

    const shortfall = amount - availableToSpend;
    const payment = await paymentServiceInstance.initiate({
      userId,
      purpose: "SUPPLIER_RFP_PACK",
      amount: shortfall,
      target,
      metadata: {
        kind,
        businessId: parent.id,
        pack: body.pack,
        credits,
        promotionAmount: amount,
        returnPath: body.returnPath ?? packReturnPath(parent.id, kind),
      },
    });

    return {
      ...payment,
      walletBalance: Math.round(wallet.balance),
      availableToSpend,
      requiredAmount: amount,
      shortfall,
    };
  }

  async fulfillPackAfterTopUp(userId: number, metadata: SupplierRfpPackMetadata, tx: DbOrTx) {
    assertPhase1MoneyKind(metadata.kind);
    return this.completePackPurchase(
      userId,
      metadata.kind,
      metadata.businessId,
      metadata.pack,
      metadata.credits,
      Math.round(metadata.promotionAmount),
      tx,
    );
  }

  private async completePackPurchase(
    userId: number,
    kind: BusinessKind,
    businessId: number,
    pack: SupplyRfpPackPurchaseType["pack"],
    credits: number,
    amount: number,
    tx?: DbOrTx,
  ) {
    const run = async (db: DbOrTx) => {
      if (amount > 0) {
        await this.wallet.purchase(userId, amount, `بسته سهمیه درخواست باز (${credits})`, db, {
          allowCredit: true,
          spendProfile: "promo",
          referenceType: "BUSINESS_PROFILE",
          referenceId: businessId,
          referenceCode: `SUPPLY-RFP-${pack}-${businessId}`,
        });
      }

      const account = await this.getOrCreateAccount(businessId, db);
      const next = account.creditsRemaining + credits;
      await db
        .update(supplierRfpCreditAccounts)
        .set({ creditsRemaining: next })
        .where(eq(supplierRfpCreditAccounts.id, account.id));

      await db.insert(supplierRfpCreditLedger).values({
        businessId,
        delta: credits,
        reason: "PACK_PURCHASE",
        stackKind: kind,
        description: `خرید بسته ${pack}`,
      });

      return {
        outcome: "WALLET_PAID" as const,
        businessId,
        pack,
        creditsAdded: credits,
        creditsRemaining: next,
        amount,
      };
    };

    if (tx) return run(tx);
    return this.db.instance.transaction(run);
  }

  private async maybeResetPeriod(
    account: typeof supplierRfpCreditAccounts.$inferSelect,
    db: DbOrTx = this.db.instance,
  ) {
    const started = account.periodStartedAt instanceof Date ? account.periodStartedAt : new Date(account.periodStartedAt);
    if (Date.now() - started.getTime() < PERIOD_MS) return account;

    await db
      .update(supplierRfpCreditAccounts)
      .set({ periodFreeUsed: 0, periodStartedAt: new Date() })
      .where(eq(supplierRfpCreditAccounts.id, account.id));

    const [row] = await db
      .select()
      .from(supplierRfpCreditAccounts)
      .where(eq(supplierRfpCreditAccounts.id, account.id))
      .limit(1);
    return row ?? account;
  }
}

export const supplyRfpCreditsServiceInstance = new SupplyRfpCreditsService(
  dbServiceInstance,
  walletServiceInstance,
);
