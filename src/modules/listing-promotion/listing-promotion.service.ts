import { and, eq, isNull } from "drizzle-orm";

import { businessEquipmentOfferings, businessProfiles, classifiedListings, ownerProductRegistrations } from "@/config";
import { toDecimalString } from "@/common";
import { AppError } from "@/core";
import type { ListingPromotionType, PromotableEntityType } from "@/config/schema/enums";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import type { PromotionFeesSettings } from "@modules/platform-settings/platform-settings.registry";
import { enrichPromotionFeesSettings } from "@modules/platform-settings/promotion-fees.utils";
import { walletServiceInstance, WalletService } from "@modules/wallet/wallet.service";
import { paymentServiceInstance } from "@modules/payment/payment.service";
import type { PromotionPaymentMetadata } from "@modules/payment/payment.dto";
import type { DbOrTx } from "@/common/types/db.types";
import {
  addDays,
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
  BUSINESS: "تأمین‌کننده",
  EQUIPMENT_OFFERING: "ماشین",
};

const PROMOTION_LABELS: Record<ListingPromotionType, string> = {
  UPGRADE: "ارتقاء",
  DISCOUNT: "تخفیف و ارتقاء",
  QUICK_SALE: "فروش فوری",
  SPECIAL_SALE: "فروش ویژه",
};

const promotionReturnPath = (entity: PromotableEntityType, listingId: number) => {
  switch (entity) {
    case "CLASSIFIED":
      return `/profile/ads/${listingId}`;
    case "OWNER_PRODUCT":
      return `/profile/products/${listingId}`;
    case "BUSINESS":
      return `/profile/business/${listingId}`;
    case "EQUIPMENT_OFFERING":
      return `/equipment/${listingId}`;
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
};

type PromotionUpdate = {
  promotionTier: number;
  promotionUntil: Date | null;
  promotionDiscountPercent: string | null;
  discount?: string | null;
  promotionStyleBadge?: string | null;
  publishedAt: Date;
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
    const fees =
      entity === "CLASSIFIED"
        ? settings.classified
        : entity === "OWNER_PRODUCT"
          ? settings.ownerProduct
          : entity === "BUSINESS"
            ? settings.business
            : settings.equipmentOffering;

    switch (type) {
      case "UPGRADE":
        return fees.upgrade.amount;
      case "DISCOUNT":
        return fees.discount.amount;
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

  async purchase(userId: number, entity: PromotableEntityType, listingId: number, body: ListingPromotionPurchaseBodyType) {
    const settings = await platformSettingsServiceInstance.get("promotion_fees");
    const amount = Math.round(this.resolveFee(settings, entity, body.type, body.specialSaleDays));
    const listing = await this.getListing(entity, listingId, { ownerUserId: userId });
    this.validatePromotionBody(entity, listing, body);
    body.promotionStyleBadge = (await this.resolveStyleBadge(entity, body.type, body.promotionStyleBadge)) ?? undefined;

    const walletBalance = Math.round(await this.wallet.getBalance(userId));
    if (walletBalance >= amount) {
      return this.completeWalletPurchase(userId, entity, listingId, listing, body, amount);
    }

    const shortfall = amount - walletBalance;
    const payment = await paymentServiceInstance.initiate({
      userId,
      purpose: "LISTING_PROMOTION",
      amount: shortfall,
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
      requiredAmount: amount,
      shortfall,
    };
  }

  async fulfillAfterTopUp(userId: number, metadata: PromotionPaymentMetadata, tx: DbOrTx) {
    const listing = await this.getListing(metadata.entity, metadata.listingId, { ownerUserId: userId }, tx);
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
      );
      await this.persistPromotionUpdate(db, entity, listingId, result.dbUpdate);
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

  async grantPromotion(entity: PromotableEntityType, listingId: number, body: AdminListingPromotionGrantBodyType) {
    if (body.clearPromotion) {
      const now = new Date();
      const update = this.buildClearPromotionUpdate(now);
      const dbUpdate = this.toDbUpdate(entity, update);
      await this.persistPromotionUpdate(this.db.instance, entity, listingId, dbUpdate);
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
    await this.persistPromotionUpdate(this.db.instance, entity, listingId, dbUpdate);

    return {
      listingId,
      entity,
      type: body.type,
      promotionTier: update.promotionTier,
      promotionUntil: update.promotionUntil,
      promotionDiscountPercent: update.promotionDiscountPercent ? Number(update.promotionDiscountPercent) : null,
    };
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

    if (entity === "BUSINESS") {
      await db.update(businessProfiles).set(dbUpdate).where(eq(businessProfiles.id, listingId));
      return;
    }

    await db.update(businessEquipmentOfferings).set(dbUpdate).where(eq(businessEquipmentOfferings.id, listingId));
  }

  private toDbUpdate(entity: PromotableEntityType, update: PromotionUpdate) {
    if (entity === "CLASSIFIED" || entity === "OWNER_PRODUCT") {
      return update;
    }

    const { discount: _discount, promotionStyleBadge: _badge, ...rest } = update;
    return rest;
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

    if (entity === "BUSINESS" && body.type === "DISCOUNT") {
      throw new AppError("تخفیف برای تأمین‌کننده قابل استفاده نیست.", 400);
    }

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
      publishedAt: now,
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
      publishedAt: now,
      updatedAt: now,
    };

    if (nextTier === PROMOTION_TIER.UPGRADE) {
      update.promotionUntil = addDays(now, 1);
      return update;
    }

    if (nextTier === PROMOTION_TIER.DISCOUNT) {
      const discount = toDecimalString(body.discountPercent!) ?? null;
      update.promotionDiscountPercent = discount;
      update.discount = discount;
      return update;
    }

    if (nextTier === PROMOTION_TIER.QUICK_SALE) {
      update.promotionUntil = addDays(now, 7);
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

    if (entity === "BUSINESS" && body.type === "DISCOUNT") {
      throw new AppError("تخفیف برای تأمین‌کننده قابل استفاده نیست.", 400);
    }

    if (body.type === "DISCOUNT") {
      if (!skipPriceValidation && !hasPrice) {
        throw new AppError("برای تخفیف، ثبت قیمت الزامی است.", 400);
      }
      if (!body.discountPercent) throw new AppError("درصد تخفیف الزامی است.", 400);
    }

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

    if (!skipPriceValidation && body.discountPercent && !hasPrice && body.type !== "DISCOUNT" && entity !== "BUSINESS") {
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
      publishedAt: now,
      updatedAt: now,
    };

    if (currentTier < nextTier) {
      update.promotionTier = nextTier;

      if (nextTier === PROMOTION_TIER.UPGRADE) {
        update.promotionUntil = addDays(now, 1);
      }

      if (nextTier === PROMOTION_TIER.DISCOUNT) {
        update.promotionDiscountPercent = toDecimalString(body.discountPercent!) ?? null;
        update.discount = update.promotionDiscountPercent;
      }

      if (nextTier === PROMOTION_TIER.QUICK_SALE) {
        update.promotionUntil = addDays(now, 7);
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

    if (entity === "BUSINESS") {
      const [row] = await db
        .select({
          id: businessProfiles.id,
          userId: businessProfiles.ownerUserId,
          promotionTier: businessProfiles.promotionTier,
          promotionUntil: businessProfiles.promotionUntil,
          promotionDiscountPercent: businessProfiles.promotionDiscountPercent,
          publishedAt: businessProfiles.publishedAt,
        })
        .from(businessProfiles)
        .where(
          and(
            eq(businessProfiles.id, listingId),
            scope?.ownerUserId != null ? eq(businessProfiles.ownerUserId, scope.ownerUserId) : undefined,
            scope?.ownerUserId != null ? eq(businessProfiles.status, "ACTIVE") : undefined,
            isNull(businessProfiles.deletedAt),
          ),
        )
        .limit(1);

      if (!row) throw new AppError("کسب‌وکار یافت نشد.", 404);
      return { ...row, price: null };
    }

    const [row] = await db
      .select({
        id: businessEquipmentOfferings.id,
        userId: businessProfiles.ownerUserId,
        price: businessEquipmentOfferings.priceRate,
        promotionTier: businessEquipmentOfferings.promotionTier,
        promotionUntil: businessEquipmentOfferings.promotionUntil,
        promotionDiscountPercent: businessEquipmentOfferings.promotionDiscountPercent,
        publishedAt: businessEquipmentOfferings.publishedAt,
      })
      .from(businessEquipmentOfferings)
      .innerJoin(businessProfiles, eq(businessEquipmentOfferings.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessEquipmentOfferings.id, listingId),
          scope?.ownerUserId != null ? eq(businessProfiles.ownerUserId, scope.ownerUserId) : undefined,
          scope?.ownerUserId != null ? eq(businessEquipmentOfferings.status, "ACTIVE") : undefined,
          isNull(businessEquipmentOfferings.deletedAt),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError("ماشین یافت نشد.", 404);
    return row;
  }
}

export const listingPromotionServiceInstance = new ListingPromotionService(dbServiceInstance, walletServiceInstance);
