import { getTableName, sql } from "drizzle-orm";

import { businessProfiles } from "@/config";
import type { GoodsBusinessKind } from "@/config/schema/enums";

import { supplierListingsTableName, supplyStack } from "./supply-kind.utils";

/**
 * Organic supplier order, separate from trust and paid promotion.
 *
 * The score is the last 14 days of useful work: a fresh listing, a price,
 * a photo, an answered inquiry, and recent reviews. A store published in
 * the last 7 days gets a short debut. A 0–6 daily nudge, stable for the
 * Tehran calendar day, lets similar stores trade places tomorrow without
 * moving a store that is clearly ahead.
 */
const FRESH_DAYS = 14;
const DEBUT_DAYS = 7;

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
    LEAST(24, 8 * (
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
      SELECT LEAST(60, GREATEST(-40, COALESCE(SUM(
        CASE
          WHEN review.score >= 5 THEN 20
          WHEN review.score = 4 THEN 10
          WHEN review.score = 2 THEN -10
          WHEN review.score IS NOT NULL AND review.score <= 1 THEN -20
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
    + CASE
        WHEN ${businessProfiles.publishedAt} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${sql.raw(String(DEBUT_DAYS))} DAY)
        THEN 16
        ELSE 0
      END
    + (
      6 - (
        CRC32(CONCAT(
          ${businessId},
          ':',
          DATE_FORMAT(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 210 MINUTE), '%Y-%m-%d')
        )) % 7
      )
    )
  )`;
}
