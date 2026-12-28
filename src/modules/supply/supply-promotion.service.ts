import { and, count, eq, gte, isNull, sql } from "drizzle-orm";

import { supplyStack } from "@modules/supply/supply-kind.utils";
import type { BusinessKind, SupplyPromotionTier } from "@/config/schema/enums";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { paymentServiceInstance } from "@modules/payment/payment.service";
import { requirePaymentGateway } from "@modules/payment/payment-gateway";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import type { SupplyMarketplaceSettings } from "@modules/platform-settings/platform-settings.registry";
import { SUPPLY_ESCROW_KINDS } from "@modules/supply/supply-contract.service";
import type {
  SupplyBidSlotPackType,
  SupplyPromotionTierPurchaseType,
  SupplyRequestPromotionMetadata,
} from "@modules/supply/supply-promotion.dto";
import type { RequestMatchRow } from "@modules/supply/supply-matching.utils";
import { walletServiceInstance, WalletService } from "@modules/wallet/wallet.service";
import { supplyRequestBuyerUrl } from "@modules/supply/supply.utils";

/** Phase 1 paid upgrades ship on product-supply first (same gate as escrow). */
export const SUPPLY_PHASE1_MONEY_KINDS: readonly BusinessKind[] = SUPPLY_ESCROW_KINDS;

function assertPhase1MoneyKind(kind: BusinessKind) {
  if (!SUPPLY_PHASE1_MONEY_KINDS.includes(kind)) {
    throw new AppError("ارتقا و بسته‌های پولی فعلاً فقط برای تأمین محصول فعال است.", 501);
  }
}

function requestTable(kind: BusinessKind) {
  return supplyStack(kind).requests;
}

function hoursFromNow(hours: number) {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function promotionReturnPath(kind: BusinessKind, requestId: number) {
  return supplyRequestBuyerUrl(requestId, kind);
}

function asDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

type PromoAction = SupplyRequestPromotionMetadata["action"];

export class SupplyPromotionService {
  constructor(
    private readonly db: DBService,
    private readonly wallet: WalletService,
  ) {}

  getFees(settings: SupplyMarketplaceSettings) {
    return {
      enabled: settings.requestPromotion.enabled,
      quickFeeToman: settings.requestPromotion.quickFeeToman,
      pinFeeToman: settings.requestPromotion.pinFeeToman,
      quickDurationHours: settings.requestPromotion.quickDurationHours,
      pinDurationHours: settings.requestPromotion.pinDurationHours,
      maxQuickPerBuyerPerWeek: settings.requestPromotion.maxQuickPerBuyerPerWeek,
      slotPackPlus5FeeToman: settings.bidLimits.slotPackPlus5FeeToman,
      slotPackUnlimitedFeeToman: settings.bidLimits.slotPackUnlimitedFeeToman,
      quickBonusSlots: settings.bidLimits.quickBonusSlots,
      pinIncludesUnlimitedBids: settings.bidLimits.pinIncludesUnlimitedBids,
      enforceBidCaps: settings.bidLimits.enforceBidCaps,
    };
  }

  async getPromotionFees() {
    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    return this.getFees(settings);
  }

  async purchasePromotion(
    userId: number,
    kind: BusinessKind,
    requestId: number,
    body: SupplyPromotionTierPurchaseType,
    target?: string,
  ) {
    assertPhase1MoneyKind(kind);
    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    if (!settings.requestPromotion.enabled) {
      throw new AppError("ارتقای درخواست فعلاً غیرفعال است.", 403);
    }

    const request = await this.requireBuyerOpenRequest(userId, kind, requestId);
    if (request.requestKind === "PRICE_INQUIRY") {
      throw new AppError("استعلام قیمت قابل ارتقا نیست.", 400);
    }
    if (request.visibility !== "OPEN") {
      throw new AppError("فقط درخواست‌های باز قابل ارتقا هستند.", 400);
    }

    const action: PromoAction = body.tier;
    if (action === "QUICK") {
      await this.assertQuickWeeklyCap(userId, kind, settings);
    }
    if (action === "PINNED") {
      const pinUntil = asDate(request.pinUntil);
      if (request.promotionTier === "PINNED" && pinUntil && pinUntil.getTime() > Date.now()) {
        throw new AppError("این درخواست هم‌اکنون در وضعیت پین است.", 409);
      }
    }

    const amount =
      action === "QUICK"
        ? Math.round(settings.requestPromotion.quickFeeToman)
        : Math.round(settings.requestPromotion.pinFeeToman);
    if (amount <= 0) {
      return this.completePromotion(userId, kind, requestId, action, 0);
    }

    return this.payOrRedirect(userId, kind, requestId, action, amount, body.returnPath, target);
  }

  async purchaseBidSlots(
    userId: number,
    kind: BusinessKind,
    requestId: number,
    body: SupplyBidSlotPackType,
    target?: string,
  ) {
    assertPhase1MoneyKind(kind);
    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    if (!settings.requestPromotion.enabled && !settings.bidLimits.enforceBidCaps) {
      throw new AppError("خرید ظرفیت پیشنهاد فعلاً لازم نیست.", 403);
    }

    await this.requireBuyerOpenRequest(userId, kind, requestId);
    const action: PromoAction = body.pack === "PLUS_5" ? "BID_SLOTS_PLUS_5" : "BID_SLOTS_UNLIMITED";
    const amount =
      body.pack === "PLUS_5"
        ? Math.round(settings.bidLimits.slotPackPlus5FeeToman)
        : Math.round(settings.bidLimits.slotPackUnlimitedFeeToman);
    if (amount <= 0) {
      return this.completePromotion(userId, kind, requestId, action, 0);
    }

    return this.payOrRedirect(userId, kind, requestId, action, amount, body.returnPath, target);
  }

  async fulfillAfterTopUp(userId: number, metadata: SupplyRequestPromotionMetadata, tx: DbOrTx) {
    assertPhase1MoneyKind(metadata.kind);
    return this.completePromotion(
      userId,
      metadata.kind,
      metadata.requestId,
      metadata.action,
      Math.round(metadata.promotionAmount),
      tx,
    );
  }

  private async payOrRedirect(
    userId: number,
    kind: BusinessKind,
    requestId: number,
    action: PromoAction,
    amount: number,
    returnPath?: string,
    target?: string,
  ) {
    requirePaymentGateway(target);
    const wallet = await this.wallet.getWallet(userId);
    const availableToSpend = Math.round(wallet.availableForPromo);
    if (availableToSpend >= amount) {
      return this.completePromotion(userId, kind, requestId, action, amount);
    }

    const shortfall = amount - availableToSpend;
    const payment = await paymentServiceInstance.initiate({
      userId,
      purpose: "SUPPLY_REQUEST_PROMOTION",
      amount: shortfall,
      target,
      metadata: {
        kind,
        requestId,
        action,
        promotionAmount: amount,
        returnPath: returnPath ?? promotionReturnPath(kind, requestId),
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

  private async completePromotion(
    userId: number,
    kind: BusinessKind,
    requestId: number,
    action: PromoAction,
    amount: number,
    tx?: DbOrTx,
  ) {
    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const t = requestTable(kind);

    const run = async (db: DbOrTx) => {
      const request = await this.requireBuyerOpenRequest(userId, kind, requestId, db);
      const now = new Date();
      const patch: Record<string, unknown> = {
        promotionPaidAt: now,
      };

      if (action === "QUICK") {
        patch.quickUntil = hoursFromNow(settings.requestPromotion.quickDurationHours);
        const pinUntil = asDate(request.pinUntil);
        const pinActive = request.promotionTier === "PINNED" && pinUntil && pinUntil.getTime() > now.getTime();
        patch.promotionTier = (pinActive ? "PINNED" : "QUICK") satisfies SupplyPromotionTier;
      } else if (action === "PINNED") {
        patch.promotionTier = "PINNED" satisfies SupplyPromotionTier;
        patch.pinUntil = hoursFromNow(settings.requestPromotion.pinDurationHours);
        patch.quickUntil = hoursFromNow(settings.requestPromotion.quickDurationHours);
      } else if (action === "BID_SLOTS_PLUS_5") {
        patch.bidSlotsPurchased = sql`${t.bidSlotsPurchased} + 5`;
      } else if (action === "BID_SLOTS_UNLIMITED") {
        patch.maxBidCount = 9999;
      }

      if (amount > 0) {
        await this.wallet.purchase(userId, amount, `ارتقای درخواست تأمین #${requestId}`, db, {
          allowCredit: true,
          spendProfile: "promo",
          referenceType: kind === "PRODUCT" ? "PRODUCT_SUPPLY_REQUEST" : "INPUTS_SUPPLY_REQUEST",
          referenceId: requestId,
          referenceCode: `SUPPLY-PROMO-${action}-${kind}-${requestId}`,
        });
      }

      await db.update(t).set(patch).where(eq(t.id, requestId));

      const [updated] = await db.select().from(t).where(eq(t.id, requestId)).limit(1);
      return updated!;
    };

    const updated = tx ? await run(tx) : await this.db.instance.transaction(run);

    if (action === "QUICK" || action === "PINNED") {
      const { supplyRequestServiceInstance } = await import("@modules/supply/supply-request.service");
      await supplyRequestServiceInstance.notifyMatchedSuppliersForRequest(
        kind,
        updated as RequestMatchRow & { title?: string },
        action === "PINNED" ? "درخواست تأمین پین شد" : "درخواست تأمین فوری",
      );
    }

    return {
      outcome: "WALLET_PAID" as const,
      request: updated,
      action,
      amount,
    };
  }

  private async assertQuickWeeklyCap(userId: number, kind: BusinessKind, settings: SupplyMarketplaceSettings) {
    const max = settings.requestPromotion.maxQuickPerBuyerPerWeek;
    if (max <= 0) return;

    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const t = requestTable(kind);
    const [{ total }] = await this.db.instance
      .select({ total: count() })
      .from(t)
      .where(
        and(
          eq(t.requesterUserId, userId),
          isNull(t.deletedAt),
          gte(t.promotionPaidAt, weekAgo),
          sql`${t.promotionTier} IN ('QUICK', 'PINNED')`,
        ),
      );

    if (Number(total) >= max) {
      throw new AppError("سقف ارتقای فوری هفتگی شما تکمیل شده است.", 429);
    }
  }

  private async requireBuyerOpenRequest(
    userId: number,
    kind: BusinessKind,
    requestId: number,
    db: DbOrTx = this.db.instance,
  ) {
    const t = requestTable(kind);
    const [row] = await db
      .select()
      .from(t)
      .where(and(eq(t.id, requestId), eq(t.requesterUserId, userId), isNull(t.deletedAt)))
      .limit(1);
    if (!row) throw new AppError("درخواست یافت نشد.", 404);
    if (row.status !== "OPEN" && row.status !== "PENDING_ADMIN") {
      throw new AppError("این درخواست قابل ارتقا نیست.", 409);
    }
    return row;
  }
}

export const supplyPromotionServiceInstance = new SupplyPromotionService(
  dbServiceInstance,
  walletServiceInstance,
);
