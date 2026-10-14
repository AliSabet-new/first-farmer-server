ALTER TABLE `business_profiles`
  ADD COLUMN `listing_mode` enum('INQUIRY','BUY_LINK') NOT NULL DEFAULT 'INQUIRY',
  ADD INDEX `ix_business_profiles_listing_mode` (`listing_mode`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `listing_buy_links` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `kind` enum('PRODUCT','INPUTS','EQUIPMENT') NOT NULL,
  `listing_id` bigint unsigned NOT NULL,
  `url` varchar(512) NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_listing_buy_links_kind_listing` (`kind`, `listing_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
