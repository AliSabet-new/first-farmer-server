import { and, eq, isNull } from "drizzle-orm";

import { classifiedListings, ownerProductRegistrations } from "@/config";
import { toDecimalString } from "@/common";
import { AppError } from "@/core";
import type { ListingEntityType, ListingPromotionType } from "@/config/schema/enums";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import type {
  PromotionFeesSettings,
} from "@modules/platform-settings/platform-settings.registry";
import { enrichPromotionFeesSettings } from "@modules/platform-settings/promotion-fees.utils";
import { walletServiceInstance, WalletService } from "@modules/wallet/wallet.service";
import {
  addDays,
  PROMOTION_TIER,
  PROMOTION_TYPE_TO_TIER,
  resolveNextPromotionTier,
  type PromotionTier,
} from "@modules/listing-promotion/listing-promotion.utils";
import type { ListingPromotionPurchaseBodyType } from "@modules/listing-promotion/listing-promotion.dto";

import { dbServiceInstance, DBService } from "@/core";

const ENTITY_LABELS: Record<ListingEntityType, string> = {
  CLASSIFIED: "آگهی",
  OWNER_PRODUCT: "محصول",
};

const PROMOTION_LABELS: Record<ListingPromotionType, string> = {
  UPGRADE: "ارتقاء",
  DISCOUNT: "تخفیف و ارتقاء",
  QUICK_SALE: "فروش فوری",
  SPECIAL_SALE: "فروش ویژه",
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
    entity: ListingEntityType,
    type: ListingPromotionType,
    specialSaleDays?: number,
  ) {
    const fees = entity === "CLASSIFIED" ? settings.classified : settings.ownerProduct;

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

  async purchase(userId: number, entity: ListingEntityType, listingId: number, body: ListingPromotionPurchaseBodyType) {
    const settings = await platformSettingsServiceInstance.get("promotion_fees");
    const amount = this.resolveFee(settings, entity, body.type, body.specialSaleDays);
    const listing = await this.getOwnedListing(entity, listingId, userId);
    this.validatePurchaseBody(entity, listing, body);

    const now = new Date();
    const nextTier = PROMOTION_TYPE_TO_TIER[body.type];
    const update = this.buildPromotionUpdate(listing, body, nextTier, now);

    return this.db.instance.transaction(async (tx) => {
      await this.wallet.purchase(
        userId,
        amount,
        `${PROMOTION_LABELS[body.type]} ${ENTITY_LABELS[entity]} #${listingId}`,
        tx,
      );

      if (entity === "CLASSIFIED") {
        await tx.update(classifiedListings).set(update).where(eq(classifiedListings.id, listingId));
      } else {
        await tx.update(ownerProductRegistrations).set(update).where(eq(ownerProductRegistrations.id, listingId));
      }

      return {
        listingId,
        entity,
        type: body.type,
        amount,
        promotionTier: update.promotionTier,
        promotionUntil: update.promotionUntil,
        promotionDiscountPercent: update.promotionDiscountPercent
          ? Number(update.promotionDiscountPercent)
          : null,
        walletBalance: await this.wallet.getBalance(userId),
      };
    });
  }

  private validatePurchaseBody(
    entity: ListingEntityType,
    listing: ListingRow,
    body: ListingPromotionPurchaseBodyType,
  ) {
    const price = Number(listing.price ?? 0);
    const hasPrice = Number.isFinite(price) && price > 0;

    if (body.type === "DISCOUNT") {
      if (!hasPrice) throw new AppError("برای تخفیف، ثبت قیمت الزامی است.", 400);
      if (!body.discountPercent) throw new AppError("درصد تخفیف الزامی است.", 400);
    }

    if (body.type === "SPECIAL_SALE" && !body.specialSaleDays) {
      throw new AppError("مدت فروش ویژه الزامی است.", 400);
    }

    if (body.discountPercent && !hasPrice && body.type !== "DISCOUNT") {
      throw new AppError("برای نمایش تخفیف، ثبت قیمت الزامی است.", 400);
    }
  }

  private buildPromotionUpdate(
    listing: ListingRow,
    body: ListingPromotionPurchaseBodyType,
    nextTier: PromotionTier,
    now: Date,
  ) {
    const currentTier = listing.promotionTier ?? PROMOTION_TIER.NONE;
    const resolvedTier = resolveNextPromotionTier(currentTier, nextTier);

    const update: {
      promotionTier: number;
      promotionUntil: Date | null;
      promotionDiscountPercent: string | null;
      discount: string | null;
      publishedAt: Date;
      updatedAt: Date;
    } = {
      promotionTier: resolvedTier,
      promotionUntil: listing.promotionUntil,
      promotionDiscountPercent: listing.promotionDiscountPercent,
      discount: listing.promotionDiscountPercent,
      publishedAt: now,
      updatedAt: now,
    };

    if (currentTier < nextTier) {
      update.promotionTier = nextTier;

      if (nextTier === PROMOTION_TIER.UPGRADE) {
        update.promotionUntil = addDays(now, 1);
      }

      if (nextTier === PROMOTION_TIER.DISCOUNT) {
        update.promotionDiscountPercent = toDecimalString(body.discountPercent!);
        update.discount = update.promotionDiscountPercent;
      }

      if (nextTier === PROMOTION_TIER.QUICK_SALE) {
        update.promotionUntil = addDays(now, 7);
        if (body.discountPercent) {
          update.promotionDiscountPercent = toDecimalString(body.discountPercent);
          update.discount = update.promotionDiscountPercent;
        }
      }

      if (nextTier === PROMOTION_TIER.SPECIAL_SALE) {
        update.promotionUntil = addDays(now, body.specialSaleDays!);
        if (body.discountPercent) {
          update.promotionDiscountPercent = toDecimalString(body.discountPercent);
          update.discount = update.promotionDiscountPercent;
        }
      }
    } else if (body.discountPercent) {
      update.promotionDiscountPercent = toDecimalString(body.discountPercent);
      update.discount = update.promotionDiscountPercent;
    }

    return update;
  }

  private async getOwnedListing(entity: ListingEntityType, listingId: number, userId: number): Promise<ListingRow> {
    if (entity === "CLASSIFIED") {
      const [row] = await this.db.instance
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
            eq(classifiedListings.userId, userId),
            isNull(classifiedListings.deletedAt),
          ),
        )
        .limit(1);

      if (!row) throw new AppError("آگهی یافت نشد.", 404);
      return row;
    }

    const [row] = await this.db.instance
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
          eq(ownerProductRegistrations.userId, userId),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError("محصول یافت نشد.", 404);
    return row;
  }
}

export const listingPromotionServiceInstance = new ListingPromotionService(
  dbServiceInstance,
  walletServiceInstance,
);
