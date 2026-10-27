import { getTableName, sql } from "drizzle-orm";

import { serviceOfferings, servicePresence, serviceProfiles } from "@/config";

/**
 * Organic service-provider browse activity score.
 *
 * Trust is a **hard lane** in ORDER BY (`trust_level DESC` → verified, then not).
 * Paid/featured (when introduced as trust ≥ 3) sits above verified automatically.
 * This score only ranks **within** a trust lane.
 */
const FRESH_DAYS = 14;

const TEHRAN_DATE = `DATE_FORMAT(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 210 MINUTE), '%Y-%m-%d')`;
const TEHRAN_SLOT = `FLOOR(HOUR(DATE_ADD(UTC_TIMESTAMP(), INTERVAL 210 MINUTE)) / 4)`;

function liveOffering(alias: string) {
  return `${alias}.status = 'ACTIVE'
    AND ${alias}.deleted_at IS NULL
    AND ${alias}.published_at IS NOT NULL
    AND ${alias}.published_at <= CURRENT_TIMESTAMP(3)`;
}

export function serviceDiscoveryScore() {
  const profileId = sql`${serviceProfiles.id}`;
  const offerings = getTableName(serviceOfferings);
  const presence = getTableName(servicePresence);
  const live = liveOffering("offering");

  return sql<number>`(
    /* New-profile spotlight inside its trust lane. */
    CASE
      WHEN ${serviceProfiles.publishedAt} IS NULL THEN 0
      WHEN ${serviceProfiles.publishedAt} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 3 DAY) THEN 72
      WHEN ${serviceProfiles.publishedAt} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 7 DAY) THEN 50
      WHEN ${serviceProfiles.publishedAt} >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 14 DAY) THEN 28
      ELSE 0
    END

    /* Live offerings catalog. */
    + LEAST(16, 4 * (
      SELECT COUNT(*) FROM ${sql.raw(offerings)} AS offering
      WHERE offering.service_profile_id = ${profileId}
        AND ${sql.raw(live)}
    ))

    /* Fresh offering churn (14d). */
    + LEAST(24, 8 * (
      SELECT COUNT(*) FROM ${sql.raw(offerings)} AS offering
      WHERE offering.service_profile_id = ${profileId}
        AND ${sql.raw(live)}
        AND (
          offering.published_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${sql.raw(String(FRESH_DAYS))} DAY)
          OR offering.updated_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${sql.raw(String(FRESH_DAYS))} DAY)
        )
    ))

    /* Priced offerings. */
    + LEAST(10, 2 * (
      SELECT COUNT(*) FROM ${sql.raw(offerings)} AS offering
      WHERE offering.service_profile_id = ${profileId}
        AND ${sql.raw(live)}
        AND offering.price_rate IS NOT NULL
        AND offering.price_rate > 0
    ))

    /* Recent presence pulse (AVAILABLE/BUSY preferred over stale OFFLINE). */
    + CASE
        WHEN EXISTS (
          SELECT 1 FROM ${sql.raw(presence)} AS presence
          WHERE presence.service_profile_id = ${profileId}
            AND presence.status IN ('AVAILABLE', 'BUSY')
            AND presence.updated_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)
        ) THEN 18
        WHEN EXISTS (
          SELECT 1 FROM ${sql.raw(presence)} AS presence
          WHERE presence.service_profile_id = ${profileId}
            AND presence.updated_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL ${sql.raw(String(FRESH_DAYS))} DAY)
        ) THEN 8
        ELSE 0
      END

    /* Years of experience (soft). */
    + LEAST(12, COALESCE(${serviceProfiles.yearsOfExperience}, 0))

    /* Daily + 4h Tehran slot shuffle. */
    + (
      11 - (
        CRC32(CONCAT(${profileId}, ':d:', ${sql.raw(TEHRAN_DATE)})) % 12
      )
    )
    + (
      CRC32(CONCAT(${profileId}, ':s:', ${sql.raw(TEHRAN_DATE)}, ':', ${sql.raw(TEHRAN_SLOT)})) % 5
    )
  )`;
}
