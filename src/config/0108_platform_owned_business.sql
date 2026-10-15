ALTER TABLE `business_profiles` DROP FOREIGN KEY `fk_bp_owner`;
--> statement-breakpoint
ALTER TABLE `business_profiles`
  MODIFY COLUMN `owner_user_id` bigint unsigned NULL;
--> statement-breakpoint
ALTER TABLE `business_profiles`
  ADD CONSTRAINT `fk_bp_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `business_owner_claims` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `business_id` bigint unsigned NOT NULL,
  `phone` varchar(20) NOT NULL,
  `otp_code` varchar(10) NOT NULL,
  `otp_expiry` timestamp(3) NOT NULL,
  `otp_try_count` int NOT NULL DEFAULT 0,
  `created_by` bigint unsigned NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_business_owner_claims_business` (`business_id`),
  CONSTRAINT `fk_boc_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_boc_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
