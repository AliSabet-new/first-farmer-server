import type { MySqlColumn } from "drizzle-orm/mysql-core";
import { and, desc, eq, gt, isNull, lte, ne, or, sql, type SQL } from "drizzle-orm";

import type { ListingPromotionType } from "@/config/schema/enums";

/** 0=none, 1=upgrade, 2=legacy discount (no longer sold), 3=quick_sale, 4=special_sale */
export const PROMOTION_TIER = {
  NONE: 0,
  UPGRADE: 1,
  DISCOUNT: 2,
  QUICK_SALE: 3,
  SPECIAL_SALE: 4,
} as const;

export type PromotionTier = (typeof PROMOTION_TIER)[keyof typeof PROMOTION_TIER];

export const PROMOTION_TYPE_TO_TIER: Record<ListingPromotionType, PromotionTier> = {
  UPGRADE: PROMOTION_TIER.UPGRADE,
  QUICK_SALE: PROMOTION_TIER.QUICK_SALE,
  SPECIAL_SALE: PROMOTION_TIER.SPECIAL_SALE,
};

export const PROMOTION_TIER_LABELS: Record<PromotionTier, string | null> = {
  [PROMOTION_TIER.NONE]: null,
  [PROMOTION_TIER.UPGRADE]: "ارتقاء یافته",
  [PROMOTION_TIER.DISCOUNT]: "تخفیف",
  [PROMOTION_TIER.QUICK_SALE]: "فوری",
  [PROMOTION_TIER.SPECIAL_SALE]: "ویژه",
};

export type PromotionListingRow = {
  promotionTier?: number | null;
  promotionUntil?: Date | null;
  promotionDiscountPercent?: string | number | null;
  discount?: string | number | null;
  publishedAt?: Date | null;
  promotionStyleBadge?: string | null;
};

const MS_DAY = 24 * 60 * 60 * 1000;

/** Pin window: upgrade = 24h, quick sale = 48h. */
export const PROMOTION_PIN_DAYS = {
  UPGRADE: 1,
  QUICK_SALE: 2,
} as const;

export function isPromotionUntilActive(until?: Date | null, now = new Date()): boolean {
  if (!until) return false;
  return until.getTime() > now.getTime();
}

export function isActiveSpecialSale(row: PromotionListingRow, now = new Date()): boolean {
  return row.promotionTier === PROMOTION_TIER.SPECIAL_SALE && isPromotionUntilActive(row.promotionUntil, now);
}

export function getEffectivePromotionDiscount(row: PromotionListingRow, now = new Date()): number {
  const tier = row.promotionTier ?? PROMOTION_TIER.NONE;

  if (tier === PROMOTION_TIER.SPECIAL_SALE) {
    if (!isActiveSpecialSale(row, now)) return 0;
    const promoRaw = Number(row.promotionDiscountPercent ?? 0);
    const listingRaw = Number(row.discount ?? 0);
    if (Number.isFinite(promoRaw) && promoRaw > 0) return promoRaw;
    if (Number.isFinite(listingRaw) && listingRaw > 0) return listingRaw;
    return 0;
  }

  const raw = Number(row.promotionDiscountPercent ?? row.discount ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;

  if (tier === PROMOTION_TIER.DISCOUNT || tier === PROMOTION_TIER.QUICK_SALE) {
    return raw;
  }

  return 0;
}

export function shouldShowUpgradeBadge(row: PromotionListingRow, now = new Date()): boolean {
  const tier = row.promotionTier ?? PROMOTION_TIER.NONE;
  if (tier === PROMOTION_TIER.NONE || tier === PROMOTION_TIER.UPGRADE || tier === PROMOTION_TIER.DISCOUNT) {
    return false;
  }

  if (tier === PROMOTION_TIER.SPECIAL_SALE) {
    return isActiveSpecialSale(row, now);
  }

  if (tier === PROMOTION_TIER.QUICK_SALE) {
    return isPromotionUntilActive(row.promotionUntil, now);
  }

  return true;
}

/**
 * UPGRADE badge/text is active only while promotionUntil is in the future.
 * Do NOT fall back to a fresh publishedAt — bumping “bring to top” must not
 * re-attach an expired upgrade.
 */
export function shouldShowUpgradedLabel(row: PromotionListingRow, now = new Date()): boolean {
  const tier = row.promotionTier ?? PROMOTION_TIER.NONE;
  if (tier !== PROMOTION_TIER.UPGRADE) return false;
  return isPromotionUntilActive(row.promotionUntil, now);
}

/** Fields to detach a timed promotion whose window has ended (does not touch publishedAt/discount). */
export function expiredTimedPromotionClearPatch(
  tier: number | null | undefined,
  until: Date | null | undefined,
  now = new Date(),
): {
  promotionTier: typeof PROMOTION_TIER.NONE;
  promotionUntil: null;
  promotionDiscountPercent: null;
  promotionStyleBadge: null;
} | null {
  const current = tier ?? PROMOTION_TIER.NONE;
  if (
    current !== PROMOTION_TIER.UPGRADE &&
    current !== PROMOTION_TIER.QUICK_SALE &&
    current !== PROMOTION_TIER.SPECIAL_SALE
  ) {
    return null;
  }
  if (isPromotionUntilActive(until, now)) return null;
  return {
    promotionTier: PROMOTION_TIER.NONE,
    promotionUntil: null,
    promotionDiscountPercent: null,
    promotionStyleBadge: null,
  };
}

export type EnrichedListingPromotion<T extends PromotionListingRow = PromotionListingRow> = T & {
  promotionTier: PromotionTier;
  promotionUntil: Date | null;
  promotionDiscountPercent: number | null;
  discount: string | number | null;
  promotionBadgeLabel: string | null;
  promotionIsSpecialSale: boolean;
  promotionIsQuickSale: boolean;
  promotionStyleBadge: string | null;
};

export function enrichListingPromotion<T extends PromotionListingRow>(
  row: T,
  now = new Date(),
): EnrichedListingPromotion<T> {
  const tier = (row.promotionTier ?? PROMOTION_TIER.NONE) as PromotionTier;
  const discountPercent = getEffectivePromotionDiscount(row, now);

  return {
    ...row,
    promotionTier: tier,
    promotionUntil: row.promotionUntil ?? null,
    promotionDiscountPercent: discountPercent > 0 ? discountPercent : null,
    discount: discountPercent > 0 ? String(discountPercent) : (row.discount ?? null),
    promotionBadgeLabel: shouldShowUpgradeBadge(row, now)
      ? PROMOTION_TIER_LABELS[tier]
      : shouldShowUpgradedLabel(row, now)
        ? PROMOTION_TIER_LABELS[PROMOTION_TIER.UPGRADE]
        : null,
    promotionIsSpecialSale: isActiveSpecialSale(row, now),
    promotionIsQuickSale:
      tier === PROMOTION_TIER.QUICK_SALE && isPromotionUntilActive(row.promotionUntil, now),
    promotionStyleBadge:
      isActiveSpecialSale(row, now) && row.promotionStyleBadge ? row.promotionStyleBadge : null,
  };
}

type PromotionColumns = {
  promotionTier: MySqlColumn;
  promotionUntil: MySqlColumn;
};

export function excludeActiveSpecialSaleWhere(columns: PromotionColumns, now = new Date()): SQL {
  return or(
    ne(columns.promotionTier, PROMOTION_TIER.SPECIAL_SALE),
    isNull(columns.promotionUntil),
    lte(columns.promotionUntil, now),
  )!;
}

/** Landing “newest” feeds: hide any listing that currently has an active promotion. */
export function excludeActivePromotionWhere(columns: PromotionColumns, now = new Date()): SQL {
  return or(isNull(columns.promotionUntil), lte(columns.promotionUntil, now))!;
}

export function activeSpecialSaleWhere(columns: PromotionColumns, now = new Date()): SQL {
  return and(
    eq(columns.promotionTier, PROMOTION_TIER.SPECIAL_SALE),
    sql`${columns.promotionUntil} IS NOT NULL`,
    gt(columns.promotionUntil, now),
  )!;
}

export function quickSaleWhere(columns: PromotionColumns): SQL {
  return eq(columns.promotionTier, PROMOTION_TIER.QUICK_SALE);
}

/** Public pin window: active QUICK_SALE (3) first, then active UPGRADE (1). Type 4 is not pinned here. */
export function promotionPinOrder(columns: PromotionColumns): SQL {
  return desc(sql`(CASE
    WHEN ${columns.promotionTier} = ${PROMOTION_TIER.QUICK_SALE}
      AND ${columns.promotionUntil} IS NOT NULL
      AND ${columns.promotionUntil} > NOW() THEN 2
    WHEN ${columns.promotionTier} = ${PROMOTION_TIER.UPGRADE}
      AND ${columns.promotionUntil} IS NOT NULL
      AND ${columns.promotionUntil} > NOW() THEN 1
    ELSE 0
  END)`);
}

/** Admin published rows: active QUICK_SALE, then UPGRADE, then SPECIAL_SALE. */
export function adminActivePromotionOrder(columns: PromotionColumns): SQL {
  return desc(sql`(CASE
    WHEN ${columns.promotionTier} = ${PROMOTION_TIER.QUICK_SALE}
      AND ${columns.promotionUntil} IS NOT NULL
      AND ${columns.promotionUntil} > NOW() THEN 3
    WHEN ${columns.promotionTier} = ${PROMOTION_TIER.UPGRADE}
      AND ${columns.promotionUntil} IS NOT NULL
      AND ${columns.promotionUntil} > NOW() THEN 2
    WHEN ${columns.promotionTier} = ${PROMOTION_TIER.SPECIAL_SALE}
      AND ${columns.promotionUntil} IS NOT NULL
      AND ${columns.promotionUntil} > NOW() THEN 1
    ELSE 0
  END)`);
}

export function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * MS_DAY);
}

export function resolveNextPromotionTier(currentTier: number, nextTier: PromotionTier): PromotionTier {
  return currentTier >= nextTier ? (currentTier as PromotionTier) : nextTier;
}
