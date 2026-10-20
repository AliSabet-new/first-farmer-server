import { getTableName, sql } from "drizzle-orm";

import { businessProfiles } from "@/config";
import type { GoodsBusinessKind } from "@/config/schema/enums";

import { supplierListingsTableName, supplyStack } from "./supply-kind.utils";

/**
 * Organic supplier browse order (directory + home strip).
 *
 * One blended score — no hard INQUIRY / BUY_LINK lanes that bury online stores.
 * Trust, a strong new-store spotlight, recent catalog work, and a Tehran-day /
 * time-slot shuffle keep the feed feeling alive while staying stable within
 * each ~4 hour slot.
 */
const FRESH_DAYS = 14;

/** Tehran wall-clock helpers (UTC+03:30). */
const TEHRAN_DATE = `DATE_FORMAT(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 210 MINUTE), '%Y-%m-%d')`;
const TEHRAN_SLOT = `FLOOR(HOUR(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 210 MINUTE)) / 4)`;

function liveListing(alias: string) {
  return `${alias}.status = 'ACTIVE'
    AND ${alias}.approval_status = 'APPROVED'
    AND ${alias}.deleted_at IS NULL
    AND (${alias}.published_at IS NULL OR ${alias}.published_at <= CURRENT_TIMESTAMP(3))`;
}

export function supplierDiscoveryScore(kind: GoodsBusinessKind) {
  const listings = supplierListingsTableName(kind);
  const stack = supplyStack(kind);
  const media = getTableName(stack.listingMedia);
  const bids = getTableName(stack.bids);
  const reviewType = stack.reviewEntityType;
  const businessId = sql`${businessProfiles.id}`;
  const live = liveListing("listing");

  return sql<number>`(
    /* Prestige — verified / featured should feel ahead of bare profiles. */
    CASE
      WHEN ${businessProfiles.trustLevel} >= 3 THEN 52
      WHEN ${businessProfiles.trustLevel} >= 2 THEN 36
      ELSE 0
    END

    /* New-store spotlight (stronger when verified) so a fresh store isn't buried. */
    + CASE
        WHEN ${businessProfiles.publishedAt} IS NULL THEN 0
        WHEN ${businessProfiles.publishedAt} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 3 DAY)
          THEN CASE WHEN ${businessProfiles.trustLevel} >= 2 THEN 72 ELSE 42 END
        WHEN ${businessProfiles.publishedAt} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY)
          THEN CASE WHEN ${businessProfiles.trustLevel} >= 2 THEN 50 ELSE 30 END
        WHEN ${businessProfiles.publishedAt} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 14 DAY)
          THEN CASE WHEN ${businessProfiles.trustLevel} >= 2 THEN 28 ELSE 16 END
        ELSE 0
      END

    /* Soft preference for online (BUY_LINK) — never a hard lane. */
    + CASE WHEN ${businessProfiles.listingMode} = 'BUY_LINK' THEN 10 ELSE 0 END

    /* Live catalog presence — empty stalls shouldn't sit on pure prestige alone forever. */
    + LEAST(12, 4 * (
      SELECT COUNT(*) FROM ${sql.raw(listings)} AS listing
      WHERE listing.business_id = ${businessId}
        AND ${sql.raw(live)}
    ))

    /* Fresh listing churn (14d). */
    + LEAST(24, 8 * (
      SELECT COUNT(*) FROM ${sql.raw(listings)} AS listing
      WHERE listing.business_id = ${businessId}
        AND ${sql.raw(live)}
        AND (
          listing.published_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${sql.raw(String(FRESH_DAYS))} DAY)
          OR listing.updated_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${sql.raw(String(FRESH_DAYS))} DAY)
        )
    ))

    + LEAST(10, 2 * (
      SELECT COUNT(*) FROM ${sql.raw(listings)} AS listing
      WHERE listing.business_id = ${businessId}
        AND ${sql.raw(live)}
        AND listing.base_price IS NOT NULL
        AND listing.base_price > 0
    ))

    + LEAST(10, 4 * (
      SELECT COUNT(DISTINCT listing.id) FROM ${sql.raw(listings)} AS listing
      INNER JOIN ${sql.raw(media)} AS media
        ON media.listing_id = listing.id
        AND media.media_kind = 'IMAGE'
        AND media.deleted_at IS NULL
      WHERE listing.business_id = ${businessId}
        AND ${sql.raw(live)}
    ))

    + LEAST(18, 6 * (
      SELECT COUNT(*) FROM ${sql.raw(bids)} AS bid
      WHERE bid.business_id = ${businessId}
        AND bid.deleted_at IS NULL
        AND bid.created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${sql.raw(String(FRESH_DAYS))} DAY)
    ))

    + (
      SELECT LEAST(48, GREATEST(-32, COALESCE(SUM(
        CASE
          WHEN review.score >= 5 THEN 16
          WHEN review.score = 4 THEN 8
          WHEN review.score = 2 THEN -8
          WHEN review.score IS NOT NULL AND review.score <= 1 THEN -16
          ELSE 0
        END
      ), 0)))
      FROM listing_reviews AS review
      INNER JOIN ${sql.raw(listings)} AS listing ON listing.id = review.entity_id
      WHERE review.entity_type = ${reviewType}
        AND listing.business_id = ${businessId}
        AND review.approval_status = 'APPROVED'
        AND review.deleted_at IS NULL
        AND review.reply_to_id IS NULL
        AND review.created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${sql.raw(String(FRESH_DAYS))} DAY)
    )

    /*
     * Daily base (0–11) + 4-hour Tehran slot (0–4).
     * Same within a slot / day; shifts across the day so the list feels dynamic.
     */
    + (
      11 - (
        CRC32(CONCAT(${businessId}, ':d:', ${sql.raw(TEHRAN_DATE)})) % 12
      )
    )
    + (
      CRC32(CONCAT(${businessId}, ':s:', ${sql.raw(TEHRAN_DATE)}, ':', ${sql.raw(TEHRAN_SLOT)})) % 5
    )
  )`;
}
