-- Split service domain from business_profiles.
-- service_profiles + service_applications become first-class;
-- all service_* FKs point at service_profiles (not business_profiles).
-- Data migration keeps the old business_id value as the new service_profile id
-- so child rows need only a column rename + FK retarget.

CREATE TABLE IF NOT EXISTS `service_profiles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `owner_user_id` bigint unsigned NOT NULL,
  `slug` varchar(220) NOT NULL,
  `contact_phone` varchar(20),
  `whatsapp_phone` varchar(20),
  `website_url` varchar(512),
  `instagram_url` varchar(512),
  `telegram_url` varchar(512),
  `status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `categories` json NOT NULL,
  `coverage_province_ids` json NOT NULL,
  `coverage_nationwide` tinyint(1) NOT NULL DEFAULT 0,
  `coverage_notes` text,
  `default_service_radius_km` int unsigned,
  `presence_sharing_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `province_id` int unsigned,
  `city_id` int unsigned,
  `latitude` decimal(10,7),
  `longitude` decimal(10,7),
  `address` varchar(500),
  `years_of_experience` int unsigned,
  `interest_tags` json NOT NULL,
  `specialty_payload` json NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` text,
  `logo_path` varchar(500),
  `cover_path` varchar(500),
  `gallery_paths` json NOT NULL,
  `video_public_id` char(36),
  `published_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_service_profiles_slug` (`slug`),
  UNIQUE KEY `uk_service_profiles_active_owner` (`owner_user_id`),
  KEY `ix_service_profiles_owner` (`owner_user_id`, `deleted_at`),
  KEY `ix_service_profiles_status` (`status`, `deleted_at`),
  KEY `ix_service_profiles_city` (`city_id`),
  CONSTRAINT `fk_service_profiles_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_profiles_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_profiles_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_applications` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `status` enum('DRAFT','PENDING','APPROVED','REJECTED','CHANGES_REQUESTED') NOT NULL DEFAULT 'DRAFT',
  `display_name` varchar(200) NOT NULL,
  `description` text,
  `contact_phone` varchar(20) NOT NULL,
  `whatsapp_phone` varchar(20),
  `website_url` varchar(512),
  `instagram_url` varchar(512),
  `telegram_url` varchar(512),
  `province_id` int unsigned,
  `city_id` int unsigned,
  `latitude` decimal(10,7),
  `longitude` decimal(10,7),
  `address` varchar(500),
  `logo_path` varchar(512),
  `cover_path` varchar(512),
  `gallery_paths` json NOT NULL,
  `video_public_id` char(36),
  `kind_payload` json NOT NULL,
  `terms_accepted_at` timestamp(3) NULL,
  `reject_reason` text,
  `reviewed_by` bigint unsigned,
  `reviewed_at` timestamp(3) NULL,
  `service_profile_id` bigint unsigned,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_service_apps_user_status` (`user_id`, `status`),
  KEY `ix_service_apps_status_created` (`status`, `created_at`),
  KEY `ix_service_apps_profile` (`service_profile_id`),
  CONSTRAINT `fk_service_apps_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_apps_reviewed_by` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_apps_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_apps_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_apps_profile` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

-- Copy existing service child + parent shell into service_profiles (id = old business_id).
INSERT INTO `service_profiles` (
  `id`,
  `owner_user_id`,
  `slug`,
  `contact_phone`,
  `whatsapp_phone`,
  `website_url`,
  `instagram_url`,
  `telegram_url`,
  `status`,
  `categories`,
  `coverage_province_ids`,
  `coverage_nationwide`,
  `coverage_notes`,
  `default_service_radius_km`,
  `presence_sharing_enabled`,
  `province_id`,
  `city_id`,
  `latitude`,
  `longitude`,
  `address`,
  `years_of_experience`,
  `interest_tags`,
  `specialty_payload`,
  `name`,
  `description`,
  `logo_path`,
  `cover_path`,
  `gallery_paths`,
  `video_public_id`,
  `published_at`,
  `created_at`,
  `updated_at`,
  `deleted_at`
)
SELECT
  sbp.`business_id`,
  bp.`owner_user_id`,
  CONCAT(bp.`slug`, '-svc-', sbp.`business_id`),
  bp.`contact_phone`,
  bp.`whatsapp_phone`,
  bp.`website_url`,
  bp.`instagram_url`,
  bp.`telegram_url`,
  sbp.`status`,
  sbp.`categories`,
  sbp.`coverage_province_ids`,
  sbp.`coverage_nationwide`,
  sbp.`coverage_notes`,
  sbp.`default_service_radius_km`,
  sbp.`presence_sharing_enabled`,
  COALESCE(sbp.`province_id`, bp.`province_id`),
  COALESCE(sbp.`city_id`, bp.`city_id`),
  COALESCE(sbp.`latitude`, bp.`latitude`),
  COALESCE(sbp.`longitude`, bp.`longitude`),
  COALESCE(sbp.`address`, bp.`address`),
  sbp.`years_of_experience`,
  sbp.`interest_tags`,
  sbp.`specialty_payload`,
  sbp.`name`,
  sbp.`description`,
  sbp.`logo_path`,
  sbp.`cover_path`,
  sbp.`gallery_paths`,
  sbp.`video_public_id`,
  bp.`published_at`,
  sbp.`created_at`,
  sbp.`updated_at`,
  bp.`deleted_at`
FROM `service_business_profiles` sbp
INNER JOIN `business_profiles` bp ON bp.`id` = sbp.`business_id`
WHERE NOT EXISTS (
  SELECT 1 FROM `service_profiles` sp WHERE sp.`id` = sbp.`business_id`
);
--> statement-breakpoint

INSERT INTO `service_applications` (
  `id`,
  `user_id`,
  `status`,
  `display_name`,
  `description`,
  `contact_phone`,
  `whatsapp_phone`,
  `website_url`,
  `instagram_url`,
  `telegram_url`,
  `province_id`,
  `city_id`,
  `latitude`,
  `longitude`,
  `address`,
  `logo_path`,
  `cover_path`,
  `gallery_paths`,
  `video_public_id`,
  `kind_payload`,
  `terms_accepted_at`,
  `reject_reason`,
  `reviewed_by`,
  `reviewed_at`,
  `service_profile_id`,
  `created_at`,
  `updated_at`,
  `deleted_at`
)
SELECT
  ba.`id`,
  ba.`user_id`,
  ba.`status`,
  ba.`display_name`,
  ba.`description`,
  ba.`contact_phone`,
  ba.`whatsapp_phone`,
  ba.`website_url`,
  ba.`instagram_url`,
  ba.`telegram_url`,
  ba.`province_id`,
  ba.`city_id`,
  ba.`latitude`,
  ba.`longitude`,
  ba.`address`,
  ba.`logo_path`,
  ba.`cover_path`,
  ba.`gallery_paths`,
  ba.`video_public_id`,
  ba.`kind_payload`,
  ba.`terms_accepted_at`,
  ba.`reject_reason`,
  ba.`reviewed_by`,
  ba.`reviewed_at`,
  CASE
    WHEN ba.`business_id` IS NOT NULL
      AND EXISTS (SELECT 1 FROM `service_profiles` sp WHERE sp.`id` = ba.`business_id`)
    THEN ba.`business_id`
    ELSE NULL
  END,
  ba.`created_at`,
  ba.`updated_at`,
  ba.`deleted_at`
FROM `business_applications` ba
WHERE ba.`kind` = 'SERVICE'
  AND NOT EXISTS (SELECT 1 FROM `service_applications` sa WHERE sa.`id` = ba.`id`);
--> statement-breakpoint

-- service_equipment_outages
ALTER TABLE `service_equipment_outages` DROP FOREIGN KEY `fk_service_equipment_outages_business`;
--> statement-breakpoint
ALTER TABLE `service_equipment_outages`
  CHANGE COLUMN `business_id` `service_profile_id` bigint unsigned NOT NULL;
--> statement-breakpoint
ALTER TABLE `service_equipment_outages`
  DROP INDEX `ix_service_equipment_outages_business_status`,
  DROP INDEX `ix_service_equipment_outages_range`,
  ADD KEY `ix_service_equipment_outages_profile_status` (`service_profile_id`, `status`, `starts_at`),
  ADD KEY `ix_service_equipment_outages_range` (`service_profile_id`, `starts_at`, `ends_at`),
  ADD CONSTRAINT `fk_service_equipment_outages_profile`
    FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
--> statement-breakpoint

-- service_availability_slots
ALTER TABLE `service_availability_slots` DROP FOREIGN KEY `fk_service_availability_slots_business`;
--> statement-breakpoint
ALTER TABLE `service_availability_slots`
  CHANGE COLUMN `business_id` `service_profile_id` bigint unsigned NOT NULL;
--> statement-breakpoint
ALTER TABLE `service_availability_slots`
  DROP INDEX `ix_service_availability_slots_business_range`,
  DROP INDEX `ix_service_availability_slots_business_status`,
  ADD KEY `ix_service_availability_slots_profile_range` (`service_profile_id`, `starts_at`, `ends_at`),
  ADD KEY `ix_service_availability_slots_profile_status` (`service_profile_id`, `status`, `deleted_at`),
  ADD CONSTRAINT `fk_service_availability_slots_profile`
    FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
--> statement-breakpoint

-- service_offerings
ALTER TABLE `service_offerings` DROP FOREIGN KEY `fk_service_offerings_business`;
--> statement-breakpoint
ALTER TABLE `service_offerings`
  CHANGE COLUMN `business_id` `service_profile_id` bigint unsigned NOT NULL;
--> statement-breakpoint
ALTER TABLE `service_offerings`
  DROP INDEX `ix_service_offerings_business_status`,
  ADD KEY `ix_service_offerings_profile_status` (`service_profile_id`, `status`, `deleted_at`),
  ADD CONSTRAINT `fk_service_offerings_profile`
    FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
--> statement-breakpoint

-- service_presence
ALTER TABLE `service_presence` DROP FOREIGN KEY `fk_service_presence_business`;
--> statement-breakpoint
ALTER TABLE `service_presence`
  CHANGE COLUMN `business_id` `service_profile_id` bigint unsigned NOT NULL;
--> statement-breakpoint
ALTER TABLE `service_presence`
  DROP INDEX `ix_service_presence_business`,
  ADD KEY `ix_service_presence_profile` (`service_profile_id`, `updated_at`),
  ADD CONSTRAINT `fk_service_presence_profile`
    FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
--> statement-breakpoint

-- service_requests.target_business_id → target_service_profile_id
ALTER TABLE `service_requests` DROP FOREIGN KEY `fk_service_requests_target_business`;
--> statement-breakpoint
ALTER TABLE `service_requests`
  CHANGE COLUMN `target_business_id` `target_service_profile_id` bigint unsigned NULL;
--> statement-breakpoint
ALTER TABLE `service_requests`
  DROP INDEX `ix_service_requests_target_business`,
  ADD KEY `ix_service_requests_target_profile` (`target_service_profile_id`, `status`),
  ADD CONSTRAINT `fk_service_requests_target_profile`
    FOREIGN KEY (`target_service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
--> statement-breakpoint

-- service_quotes
ALTER TABLE `service_quotes` DROP FOREIGN KEY `fk_service_quotes_business`;
--> statement-breakpoint
ALTER TABLE `service_quotes`
  CHANGE COLUMN `business_id` `service_profile_id` bigint unsigned NOT NULL;
--> statement-breakpoint
ALTER TABLE `service_quotes`
  DROP INDEX `ix_service_quotes_business`,
  DROP INDEX `ix_service_quotes_request_business`,
  ADD KEY `ix_service_quotes_profile` (`service_profile_id`, `status`, `created_at`),
  ADD KEY `ix_service_quotes_request_profile` (`request_id`, `service_profile_id`),
  ADD CONSTRAINT `fk_service_quotes_profile`
    FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
--> statement-breakpoint

DELETE FROM `business_applications` WHERE `kind` = 'SERVICE';
--> statement-breakpoint

ALTER TABLE `business_applications`
  MODIFY `kind` enum('PRODUCT','INPUTS','EQUIPMENT') NOT NULL;
--> statement-breakpoint

DROP TABLE IF EXISTS `service_business_profiles`;
--> statement-breakpoint

-- Remove orphan business shells that only existed for SERVICE
DELETE bp FROM `business_profiles` bp
WHERE NOT EXISTS (SELECT 1 FROM `product_business_profiles` p WHERE p.`business_id` = bp.`id`)
  AND NOT EXISTS (SELECT 1 FROM `inputs_business_profiles` i WHERE i.`business_id` = bp.`id`)
  AND NOT EXISTS (SELECT 1 FROM `equipment_business_profiles` e WHERE e.`business_id` = bp.`id`);
