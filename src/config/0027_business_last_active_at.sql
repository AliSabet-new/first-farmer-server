ALTER TABLE `business_profiles`
	ADD COLUMN `last_active_at` timestamp(3) NULL AFTER `published_at`;
--> statement-breakpoint
UPDATE `business_profiles` bp
LEFT JOIN (
	SELECT `business_id`, MAX(`updated_at`) AS `max_at`
	FROM `supplier_products`
	WHERE `deleted_at` IS NULL
	GROUP BY `business_id`
) sp ON sp.`business_id` = bp.`id`
LEFT JOIN (
	SELECT `business_id`, MAX(`created_at`) AS `max_at`
	FROM `marketplace_proposals`
	WHERE `deleted_at` IS NULL
	GROUP BY `business_id`
) mp ON mp.`business_id` = bp.`id`
SET bp.`last_active_at` = GREATEST(
	COALESCE(bp.`updated_at`, bp.`created_at`),
	COALESCE(sp.`max_at`, bp.`created_at`),
	COALESCE(mp.`max_at`, bp.`created_at`),
	COALESCE(bp.`published_at`, bp.`created_at`)
);
--> statement-breakpoint
CREATE INDEX `ix_business_profiles_last_active` ON `business_profiles` (`status`, `last_active_at`);
