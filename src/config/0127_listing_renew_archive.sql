ALTER TABLE `classified_listings`
  ADD COLUMN `archived_at` timestamp(3) NULL AFTER `expires_at`,
  ADD COLUMN `last_bumped_at` timestamp(3) NULL AFTER `archived_at`,
  ADD KEY `ix_classified_listings_archived_at` (`archived_at`);
--> statement-breakpoint
ALTER TABLE `owner_product_registrations`
  ADD COLUMN `archived_at` timestamp(3) NULL AFTER `expires_at`,
  ADD COLUMN `last_bumped_at` timestamp(3) NULL AFTER `archived_at`,
  ADD KEY `ix_opr_archived_at` (`archived_at`);
--> statement-breakpoint
UPDATE `classified_listings` cl
LEFT JOIN `platform_settings` ps ON ps.`key` = 'listing_expiry'
SET cl.`expires_at` = DATE_ADD(
  cl.`published_at`,
  INTERVAL LEAST(
    CAST(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(ps.`value`, '$.classifiedVisibilityDays')), '30') AS UNSIGNED),
    CAST(COALESCE(
      JSON_UNQUOTE(JSON_EXTRACT(ps.`value`, '$.classifiedExpireDays')),
      JSON_UNQUOTE(JSON_EXTRACT(ps.`value`, '$.classifiedPurgeDays')),
      JSON_UNQUOTE(JSON_EXTRACT(ps.`value`, '$.classifiedVisibilityDays')),
      '30'
    ) AS UNSIGNED)
  ) DAY
)
WHERE cl.`expires_at` IS NULL AND cl.`published_at` IS NOT NULL;
--> statement-breakpoint
UPDATE `owner_product_registrations` op
LEFT JOIN `platform_settings` ps ON ps.`key` = 'listing_expiry'
SET op.`expires_at` = DATE_ADD(
  op.`published_at`,
  INTERVAL LEAST(
    CAST(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(ps.`value`, '$.ownerProductVisibilityDays')), '30') AS UNSIGNED),
    CAST(COALESCE(
      JSON_UNQUOTE(JSON_EXTRACT(ps.`value`, '$.ownerProductExpireDays')),
      JSON_UNQUOTE(JSON_EXTRACT(ps.`value`, '$.ownerProductPurgeDays')),
      JSON_UNQUOTE(JSON_EXTRACT(ps.`value`, '$.ownerProductVisibilityDays')),
      '30'
    ) AS UNSIGNED)
  ) DAY
)
WHERE op.`expires_at` IS NULL AND op.`published_at` IS NOT NULL;
