import { and, eq, isNull } from "drizzle-orm";

import { classifiedListings, listingPromotionRecords, ownerProductRegistrations } from "@/config";
import { toDecimalString } from "@/common";
import { AppError } from "@/core";
import type {
  ListingPromotionRecordSource,
  ListingPromotionType,
  PromotableEntityType,
} from "@/config/schema/enums";
import { isListingVisibilityExpired } from "@modules/listing/listing-feed.utils";
import { listingWindowDays, platformSettingsServiceInstance } from "@modules/platform-settings";
import type { PromotionFeesSettings } from "@modules/platform-settings/platform-settings.registry";
import { enrichPromotionFeesSettings } from "@modules/platform-settings/promotion-fees.utils";
import { walletServiceInstance, WalletService } from "@modules/wallet/wallet.service";
import { paymentServiceInstance } from "@modules/payment/payment.service";
import { requirePaymentGateway } from "@modules/payment/payment-gateway";
import type { PromotionPaymentMetadata } from "@modules/payment/payment.dto";
import type { DbOrTx } from "@/common/types/db.types";
import {
  addDays,
  isPromotionUntilActive,
  PROMOTION_PIN_DAYS,
  PROMOTION_TIER,
  PROMOTION_TYPE_TO_TIER,
  resolveNextPromotionTier,
  type PromotionTier,
} from "@modules/listing-promotion/listing-promotion.utils";
import type {
  AdminListingPromotionGrantBodyType,
  ListingPromotionPurchaseBodyType,
} from "@modules/listing-promotion/listing-promotion.dto";
import { promotionStyleBadgeServiceInstance } from "@modules/promotion-style-badge";

import { dbServiceInstance, DBService } from "@/core";

const ENTITY_LABELS: Record<PromotableEntityType, string> = {
  CLASSIFIED: "آگهی",
  OWNER_PRODUCT: "محصول",
};

const EXPIRED_PROMOTION_MESSAGE: Partial<Record<PromotableEntityType, string>> = {
  CLASSIFIED: "مدت نمایش این آگهی به پایان رسیده و قابل ارتقا نیست.",
  OWNER_PRODUCT: "مدت نمایش این محصول به پایان رسیده و قابل ارتقا نیست.",
};

const PROMOTION_LABELS: Record<ListingPromotionType, string> = {
  UPGRADE: "ارتقاء",
  QUICK_SALE: "فروش فوری",
  SPECIAL_SALE: "فروش ویژه",
};

const promotionReturnPath = (entity: PromotableEntityType, listingId: number) => {
  switch (entity) {
    case "CLASSIFIED":
      return `/profile/ads/${listingId}`;
    case "OWNER_PRODUCT":
      return `/profile/products/${listingId}`;
    default:
      return "/profile/wallet";
  }
};

type ListingRow = {
  id: number;
  userId: number;
  price: string | null;
  promotionTier: number;
  promotionUntil: Date | null;
  promotionDiscountPercent: string | null;
  publishedAt: Date | null;
  expiresAt: Date | null;
};

type PromotionUpdate = {
  promotionTier: number;
  promotionUntil: Date | null;
  promotionDiscountPercent: string | null;
  discount?: string | null;
  promotionStyleBadge?: string | null;
  lastBumpedAt?: Date | null;
  updatedAt: Date;
};

export class ListingPromotionService {
  constructor(
    private readonly db: DBService,
    private readonly wallet: WalletService,
  ) {}

  async getFees() {
    const settings = await platformSettingsServiceInstance.get("promotion_fees");
    return enrichPromotionFeesSettings(settings);
  }

  resolveFee(
    settings: PromotionFeesSettings,
    entity: PromotableEntityType,
    type: ListingPromotionType,
    specialSaleDays?: number,
  ) {
    const fees = entity === "CLASSIFIED" ? settings.classified : settings.ownerProduct;

    switch (type) {
      case "UPGRADE":
        return fees.upgrade.amount;
      case "QUICK_SALE":
        return fees.quickSale.amount;
      case "SPECIAL_SALE": {
        const pkg = fees.specialSalePackages.find((item) => item.days === specialSaleDays);
        if (!pkg) throw new AppError("بسته فروش ویژه نامعتبر است.", 400);
        return pkg.amount;
      }
      default:
        throw new AppError("نوع ارتقاء نامعتبر است.", 400);
    }
  }

  async purchase(
    userId: number,
    entity: PromotableEntityType,
    listingId: number,
    body: ListingPromotionPurchaseBodyType,
    target?: string,
  ) {
    const settings = await platformSettingsServiceInstance.get("promotion_fees");
    const amount = Math.round(this.resolveFee(settings, entity, body.type, body.specialSaleDays));
    listingId = Number(listingId);
    const listing = await this.getListing(entity, listingId, { ownerUserId: userId });
    await this.assertListingNotExpired(entity, listing.publishedAt, listing.expiresAt);
    this.validatePromotionBody(entity, listing, body);
    body.promotionStyleBadge = (await this.resolveStyleBadge(entity, body.type, body.promotionStyleBadge)) ?? undefined;

    if (amount > 0) requirePaymentGateway(target);
    const wallet = await this.wallet.getWallet(userId);
    const walletBalance = Math.round(wallet.balance);
    const availableToSpend = Math.round(wallet.availableForPromo);
    if (availableToSpend >= amount) {
      return this.completeWalletPurchase(userId, entity, listingId, listing, body, amount);
    }

    const shortfall = amount - availableToSpend;
    const payment = await paymentServiceInstance.initiate({
      userId,
      purpose: "LISTING_PROMOTION",
      amount: shortfall,
      target,
      metadata: {
        entity,
        listingId,
        type: body.type,
        discountPercent: body.discountPercent,
        specialSaleDays: body.specialSaleDays,
        promotionStyleBadge: body.promotionStyleBadge || undefined,
        promotionAmount: amount,
        returnPath: promotionReturnPath(entity, listingId),
      },
    });

    return {
      ...payment,
      walletBalance,
      availableToSpend,
      requiredAmount: amount,
      shortfall,
    };
  }

  async fulfillAfterTopUp(userId: number, metadata: PromotionPaymentMetadata, tx: DbOrTx) {
    const listing = await this.getListing(metadata.entity, metadata.listingId, { ownerUserId: userId }, tx);
    await this.assertListingNotExpired(metadata.entity, listing.publishedAt, listing.expiresAt);
    const body: ListingPromotionPurchaseBodyType = {
      type: metadata.type,
      discountPercent: metadata.discountPercent,
      specialSaleDays: metadata.specialSaleDays,
      promotionStyleBadge: metadata.promotionStyleBadge,
    };
    this.validatePromotionBody(metadata.entity, listing, body);
    body.promotionStyleBadge =
      (await this.resolveStyleBadge(metadata.entity, body.type, body.promotionStyleBadge)) ?? undefined;

    const amount = Math.round(metadata.promotionAmount);
    return this.completeWalletPurchase(userId, metadata.entity, metadata.listingId, listing, body, amount, tx);
  }

  private async completeWalletPurchase(
    userId: number,
    entity: PromotableEntityType,
    listingId: number,
    listing: ListingRow,
    body: ListingPromotionPurchaseBodyType,
    amount: number,
    tx?: DbOrTx,
  ) {
    const result = await this.applyPromotion(entity, listingId, listing, body);
    const run = async (db: DbOrTx) => {
      await this.wallet.purchase(
        userId,
        amount,
        `${PROMOTION_LABELS[body.type]} ${ENTITY_LABELS[entity]} #${listingId}`,
        db,
        { spendProfile: "promo", allowCredit: true },
      );
      await this.persistPromotionUpdate(db, entity, listingId, result.dbUpdate);
      await this.insertPromotionRecord(db, {
        userId,
        actorUserId: userId,
        entityType: entity,
        listingId,
        promotionType: body.type,
        source: "PURCHASE",
        amount,
        specialSaleDays: body.specialSaleDays ?? null,
        promotionTier: result.payload.promotionTier,
        promotionUntil: result.payload.promotionUntil,
        promotionDiscountPercent: result.dbUpdate.promotionDiscountPercent ?? null,
        promotionStyleBadge: result.dbUpdate.promotionStyleBadge ?? null,
        previousTier: listing.promotionTier,
        previousUntil: listing.promotionUntil,
      });
      return {
        outcome: "WALLET_PAID" as const,
        ...result.payload,
        amount,
        walletBalance: Number((await this.wallet.findOrCreate(userId, db)).balance),
      };
    };

    if (tx) return run(tx);
    return this.db.instance.transaction(run);
  }

  async grantPromotion(
    entity: PromotableEntityType,
    listingId: number,
    body: AdminListingPromotionGrantBodyType,
    actorUserId?: number | null,
  ) {
    listingId = Number(listingId);
    const listing = await this.getListing(entity, listingId);

    if (body.clearPromotion) {
      const now = new Date();
      const update = this.buildClearPromotionUpdate(now);
      const dbUpdate = this.toDbUpdate(entity, update);
      await this.db.instance.transaction(async (db) => {
        await this.persistPromotionUpdate(db, entity, listingId, dbUpdate);
        await this.insertPromotionRecord(db, {
          userId: listing.userId,
          actorUserId: actorUserId ?? null,
          entityType: entity,
          listingId,
          promotionType: null,
          source: "ADMIN_CLEAR",
          amount: null,
          specialSaleDays: null,
          promotionTier: PROMOTION_TIER.NONE,
          promotionUntil: null,
          promotionDiscountPercent: null,
          promotionStyleBadge: null,
          previousTier: listing.promotionTier,
          previousUntil: listing.promotionUntil,
        });
      });
      return {
        listingId,
        entity,
        type: null,
        promotionTier: PROMOTION_TIER.NONE,
        promotionUntil: null,
        promotionDiscountPercent: null,
      };
    }

    if (!body.type) throw new AppError("نوع ارتقاء الزامی است.", 400);

    this.validateAdminGrantBody(entity, body);
    body.promotionStyleBadge = await this.resolveStyleBadge(entity, body.type, body.promotionStyleBadge);

    const now = new Date();
    const nextTier = PROMOTION_TYPE_TO_TIER[body.type];
    const update = this.buildForcedPromotionUpdate(body, nextTier, now);
    const dbUpdate = this.toDbUpdate(entity, update);
    await this.db.instance.transaction(async (db) => {
      await this.persistPromotionUpdate(db, entity, listingId, dbUpdate);
      await this.insertPromotionRecord(db, {
        userId: listing.userId,
        actorUserId: actorUserId ?? null,
        entityType: entity,
        listingId,
        promotionType: body.type!,
        source: "ADMIN_GRANT",
        amount: null,
        specialSaleDays: body.specialSaleDays ?? null,
        promotionTier: update.promotionTier,
        promotionUntil: update.promotionUntil,
        promotionDiscountPercent: update.promotionDiscountPercent ?? null,
        promotionStyleBadge: update.promotionStyleBadge ?? null,
        previousTier: listing.promotionTier,
        previousUntil: listing.promotionUntil,
      });
    });

    return {
      listingId,
      entity,
      type: body.type,
      promotionTier: update.promotionTier,
      promotionUntil: update.promotionUntil,
      promotionDiscountPercent: update.promotionDiscountPercent ? Number(update.promotionDiscountPercent) : null,
    };
  }

  private async insertPromotionRecord(
    db: Pick<DBService["instance"], "insert">,
    input: {
      userId: number;
      actorUserId?: number | null;
      entityType: PromotableEntityType;
      listingId: number;
      promotionType: ListingPromotionType | null;
      source: ListingPromotionRecordSource;
      amount: number | null;
      specialSaleDays: number | null;
      promotionTier: number;
      promotionUntil: Date | null;
      promotionDiscountPercent: string | null;
      promotionStyleBadge: string | null;
      previousTier: number | null;
      previousUntil: Date | null;
    },
  ) {
    await db.insert(listingPromotionRecords).values({
      userId: input.userId,
      actorUserId: input.actorUserId ?? null,
      entityType: input.entityType,
      listingId: input.listingId,
      promotionType: input.promotionType,
      source: input.source,
      amount: input.amount != null ? toDecimalString(input.amount) : null,
      specialSaleDays: input.specialSaleDays,
      promotionTier: input.promotionTier,
      promotionUntil: input.promotionUntil,
      promotionDiscountPercent: input.promotionDiscountPercent,
      promotionStyleBadge: input.promotionStyleBadge,
      previousTier: input.previousTier,
      previousUntil: input.previousUntil,
    });
  }

  private async applyPromotion(
    entity: PromotableEntityType,
    listingId: number,
    listing: ListingRow,
    body: ListingPromotionPurchaseBodyType,
  ) {
    const now = new Date();
    const nextTier = PROMOTION_TYPE_TO_TIER[body.type];
    const update = this.buildPromotionUpdate(listing, body, nextTier, now);
    const dbUpdate = this.toDbUpdate(entity, update);

    return {
      dbUpdate,
      payload: {
        listingId,
        entity,
        type: body.type,
        promotionTier: update.promotionTier,
        promotionUntil: update.promotionUntil,
        promotionDiscountPercent: update.promotionDiscountPercent ? Number(update.promotionDiscountPercent) : null,
      },
    };
  }

  private async persistPromotionUpdate(
    db: Pick<DBService["instance"], "update">,
    entity: PromotableEntityType,
    listingId: number,
    dbUpdate: ReturnType<ListingPromotionService["toDbUpdate"]>,
  ) {
    if (entity === "CLASSIFIED") {
      await db.update(classifiedListings).set(dbUpdate).where(eq(classifiedListings.id, listingId));
      return;
    }

    if (entity === "OWNER_PRODUCT") {
      await db.update(ownerProductRegistrations).set(dbUpdate).where(eq(ownerProductRegistrations.id, listingId));
      return;
    }

    throw new AppError("نوع موجودیت نامعتبر است.", 400);
  }

  private toDbUpdate(_entity: PromotableEntityType, update: PromotionUpdate) {
    return update;
  }

  private async resolveStyleBadge(
    entity: PromotableEntityType,
    type?: ListingPromotionType,
    slug?: string | null,
  ) {
    if (type !== "SPECIAL_SALE" || (entity !== "OWNER_PRODUCT" && entity !== "CLASSIFIED")) {
      return null;
    }

    return promotionStyleBadgeServiceInstance.assertActiveSlug(slug);
  }

  private validateAdminGrantBody(entity: PromotableEntityType, body: AdminListingPromotionGrantBodyType) {
    if (!body.type) return;

    if (
      body.type === "SPECIAL_SALE" &&
      (entity === "OWNER_PRODUCT" || entity === "CLASSIFIED") &&
      !body.promotionStyleBadge
    ) {
      throw new AppError("برچسب نمایش فروش ویژه الزامی است.", 400);
    }
  }

  private buildClearPromotionUpdate(now: Date): PromotionUpdate {
    return {
      promotionTier: PROMOTION_TIER.NONE,
      promotionUntil: null,
      promotionDiscountPercent: null,
      discount: null,
      promotionStyleBadge: null,
      updatedAt: now,
    };
  }

  private buildForcedPromotionUpdate(
    body: AdminListingPromotionGrantBodyType,
    nextTier: PromotionTier,
    now: Date,
  ): PromotionUpdate {
    const update: PromotionUpdate = {
      promotionTier: nextTier,
      promotionUntil: null,
      promotionDiscountPercent: null,
      discount: null,
      lastBumpedAt: now,
      updatedAt: now,
    };

    if (nextTier === PROMOTION_TIER.UPGRADE) {
      update.promotionUntil = addDays(now, PROMOTION_PIN_DAYS.UPGRADE);
      return update;
    }

    if (nextTier === PROMOTION_TIER.QUICK_SALE) {
      update.promotionUntil = addDays(now, PROMOTION_PIN_DAYS.QUICK_SALE);
    }

    if (nextTier === PROMOTION_TIER.SPECIAL_SALE) {
      update.promotionUntil = addDays(now, body.specialSaleDays!);
      update.promotionStyleBadge = body.promotionStyleBadge ?? null;
    } else {
      update.promotionStyleBadge = null;
    }

    const shouldClearDiscount = body.clearDiscount || body.discountPercent === 0;
    if (!shouldClearDiscount && body.discountPercent != null && body.discountPercent > 0) {
      update.promotionDiscountPercent = toDecimalString(body.discountPercent) ?? null;
      update.discount = update.promotionDiscountPercent;
    }

    return update;
  }

  private validatePromotionBody(
    entity: PromotableEntityType,
    listing: ListingRow,
    body: ListingPromotionPurchaseBodyType,
    options?: { skipPriceValidation?: boolean },
  ) {
    const price = Number(listing.price ?? 0);
    const hasPrice = Number.isFinite(price) && price > 0;
    const skipPriceValidation = options?.skipPriceValidation ?? false;

    if (body.type === "SPECIAL_SALE" && !body.specialSaleDays) {
      throw new AppError("مدت فروش ویژه الزامی است.", 400);
    }

    if (
      body.type === "SPECIAL_SALE" &&
      (entity === "OWNER_PRODUCT" || entity === "CLASSIFIED") &&
      !body.promotionStyleBadge
    ) {
      throw new AppError("برچسب نمایش فروش ویژه الزامی است.", 400);
    }

    if (!skipPriceValidation && body.discountPercent && !hasPrice) {
      throw new AppError("برای نمایش تخفیف، ثبت قیمت الزامی است.", 400);
    }
  }

  private buildPromotionUpdate(
    listing: ListingRow,
    body: ListingPromotionPurchaseBodyType,
    nextTier: PromotionTier,
    now: Date,
  ): PromotionUpdate {
    const currentTier = listing.promotionTier ?? PROMOTION_TIER.NONE;
    const resolvedTier = resolveNextPromotionTier(currentTier, nextTier);

    const update: PromotionUpdate = {
      promotionTier: resolvedTier,
      promotionUntil: listing.promotionUntil ?? null,
      promotionDiscountPercent: listing.promotionDiscountPercent ?? null,
      discount: listing.promotionDiscountPercent ?? null,
      promotionStyleBadge: null,
      lastBumpedAt: now,
      updatedAt: now,
    };

    const pinExpired = !isPromotionUntilActive(listing.promotionUntil, now);
    const renewExpiredSameTier =
      pinExpired &&
      ((body.type === "UPGRADE" && currentTier === PROMOTION_TIER.UPGRADE) ||
        (body.type === "QUICK_SALE" && currentTier === PROMOTION_TIER.QUICK_SALE));

    if (currentTier < nextTier || renewExpiredSameTier) {
      update.promotionTier = nextTier;

      if (nextTier === PROMOTION_TIER.UPGRADE) {
        update.promotionUntil = addDays(now, PROMOTION_PIN_DAYS.UPGRADE);
      }

      if (nextTier === PROMOTION_TIER.QUICK_SALE) {
        update.promotionUntil = addDays(now, PROMOTION_PIN_DAYS.QUICK_SALE);
        if (body.discountPercent) {
          update.promotionDiscountPercent = toDecimalString(body.discountPercent) ?? null;
          update.discount = update.promotionDiscountPercent;
        }
      }

      if (nextTier === PROMOTION_TIER.SPECIAL_SALE) {
        update.promotionUntil = addDays(now, body.specialSaleDays!);
        update.promotionStyleBadge = body.promotionStyleBadge ?? null;
        if (body.discountPercent) {
          update.promotionDiscountPercent = toDecimalString(body.discountPercent) ?? null;
          update.discount = update.promotionDiscountPercent;
        }
      }
    } else if (body.discountPercent) {
      update.promotionDiscountPercent = toDecimalString(body.discountPercent) ?? null;
      update.discount = update.promotionDiscountPercent;
      if (body.type === "SPECIAL_SALE" && body.promotionStyleBadge) {
        update.promotionStyleBadge = body.promotionStyleBadge;
        update.promotionUntil = addDays(now, body.specialSaleDays!);
      }
    } else if (body.type === "SPECIAL_SALE" && body.promotionStyleBadge) {
      update.promotionStyleBadge = body.promotionStyleBadge;
      update.promotionUntil = addDays(now, body.specialSaleDays!);
    }

    return update;
  }

  private async getListing(
    entity: PromotableEntityType,
    listingId: number,
    scope?: { ownerUserId: number },
    db: DbOrTx = this.db.instance,
  ): Promise<ListingRow> {
    listingId = Number(listingId);
    if (entity === "CLASSIFIED") {
      const [row] = await db
        .select({
          id: classifiedListings.id,
          userId: classifiedListings.userId,
          price: classifiedListings.price,
          promotionTier: classifiedListings.promotionTier,
          promotionUntil: classifiedListings.promotionUntil,
          promotionDiscountPercent: classifiedListings.promotionDiscountPercent,
          publishedAt: classifiedListings.publishedAt,
          expiresAt: classifiedListings.expiresAt,
        })
        .from(classifiedListings)
        .where(
          and(
            eq(classifiedListings.id, listingId),
            scope?.ownerUserId != null ? eq(classifiedListings.userId, scope.ownerUserId) : undefined,
            isNull(classifiedListings.deletedAt),
          ),
        )
        .limit(1);

      if (!row) throw new AppError("آگهی یافت نشد.", 404);
      return row;
    }

    if (entity === "OWNER_PRODUCT") {
      const [row] = await db
        .select({
          id: ownerProductRegistrations.id,
          userId: ownerProductRegistrations.userId,
          price: ownerProductRegistrations.price,
          promotionTier: ownerProductRegistrations.promotionTier,
          promotionUntil: ownerProductRegistrations.promotionUntil,
          promotionDiscountPercent: ownerProductRegistrations.promotionDiscountPercent,
          publishedAt: ownerProductRegistrations.publishedAt,
          expiresAt: ownerProductRegistrations.expiresAt,
        })
        .from(ownerProductRegistrations)
        .where(
          and(
            eq(ownerProductRegistrations.id, listingId),
            scope?.ownerUserId != null ? eq(ownerProductRegistrations.userId, scope.ownerUserId) : undefined,
            isNull(ownerProductRegistrations.deletedAt),
          ),
        )
        .limit(1);

      if (!row) throw new AppError("محصول یافت نشد.", 404);
      return row;
    }

    throw new AppError("نوع موجودیت نامعتبر است.", 400);
  }

  private async assertListingNotExpired(
    entity: PromotableEntityType,
    publishedAt: Date | string | null | undefined,
    explicitExpiresAt?: Date | string | null,
  ) {
    if (entity !== "CLASSIFIED" && entity !== "OWNER_PRODUCT") return;
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const days = listingWindowDays(expiry, entity === "CLASSIFIED" ? "classified" : "ownerProduct");
    if (isListingVisibilityExpired(publishedAt, days, new Date(), explicitExpiresAt)) {
      throw new AppError(EXPIRED_PROMOTION_MESSAGE[entity] ?? "مدت نمایش به پایان رسیده است.", 403);
    }
  }
}

export const listingPromotionServiceInstance = new ListingPromotionService(dbServiceInstance, walletServiceInstance);
