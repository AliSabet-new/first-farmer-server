-- 0087_service_domain_reset.sql
-- Wipe + recreate the service-provider domain from a clean MVP model.
-- DATA LOSS: all service_* rows are dropped (intentional reset).
--
-- Canonical product:
--   profile (like supplier, no listings) + required map HQ
--   + calendar slots + outages
--   + OPEN_REQUEST / DIRECT_INQUIRY (like RFP / price inquiry)
--   + optional rate cards (service_offerings) — not a catalog
--   + one LIVE presence pin per profile

SET FOREIGN_KEY_CHECKS = 0;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_job_events`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_quote_media`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_quotes`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_request_media`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_requests`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_presence`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_offering_media`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_offerings`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_availability_slots`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_equipment_outages`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_applications`;

--> statement-breakpoint

DROP TABLE IF EXISTS `service_profiles`;

--> statement-breakpoint

SET FOREIGN_KEY_CHECKS = 1;

--> statement-breakpoint

CREATE TABLE `service_profiles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `owner_user_id` bigint unsigned NOT NULL,
  `slug` varchar(220) NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` text NOT NULL,
  `contact_phone` varchar(20) NOT NULL,
  `whatsapp_phone` varchar(20),
  `website_url` varchar(512),
  `instagram_url` varchar(512),
  `telegram_url` varchar(512),
  `status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `trust_level` tinyint unsigned NOT NULL DEFAULT 1,
  `categories` json NOT NULL DEFAULT (JSON_ARRAY()),
  `coverage_province_ids` json NOT NULL DEFAULT (JSON_ARRAY()),
  `coverage_nationwide` tinyint(1) NOT NULL DEFAULT false,
  `coverage_notes` text,
  `default_service_radius_km` int unsigned,
  `presence_sharing_enabled` tinyint(1) NOT NULL DEFAULT false,
  `province_id` int unsigned NOT NULL,
  `city_id` int unsigned NOT NULL,
  `latitude` decimal(10,7) NOT NULL,
  `longitude` decimal(10,7) NOT NULL,
  `address` varchar(500) NOT NULL,
  `years_of_experience` int unsigned,
  `interest_tags` json NOT NULL DEFAULT (JSON_ARRAY()),
  `specialty_payload` json NOT NULL DEFAULT (JSON_OBJECT()),
  `logo_path` varchar(500),
  `cover_path` varchar(500),
  `gallery_paths` json NOT NULL DEFAULT (JSON_ARRAY()),
  `video_public_id` char(36),
  `published_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_profiles` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_profiles_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_profiles_province` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_service_profiles_city` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE UNIQUE INDEX `uk_service_profiles_slug` ON `service_profiles` (`slug`);

--> statement-breakpoint

CREATE UNIQUE INDEX `uk_service_profiles_active_owner` ON `service_profiles` (`owner_user_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_profiles_owner` ON `service_profiles` (`owner_user_id`, `deleted_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_profiles_status` ON `service_profiles` (`status`, `deleted_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_profiles_city` ON `service_profiles` (`city_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_profiles_geo` ON `service_profiles` (`latitude`, `longitude`);

--> statement-breakpoint

CREATE INDEX `ix_service_profiles_trust` ON `service_profiles` (`trust_level`, `status`);

--> statement-breakpoint

CREATE TABLE `service_applications` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `status` enum('DRAFT','PENDING','APPROVED','REJECTED','CHANGES_REQUESTED') NOT NULL DEFAULT 'DRAFT',
  `display_name` varchar(200) NOT NULL,
  `description` text NOT NULL,
  `contact_phone` varchar(20) NOT NULL,
  `whatsapp_phone` varchar(20),
  `website_url` varchar(512),
  `instagram_url` varchar(512),
  `telegram_url` varchar(512),
  `province_id` int unsigned NOT NULL,
  `city_id` int unsigned NOT NULL,
  `latitude` decimal(10,7) NOT NULL,
  `longitude` decimal(10,7) NOT NULL,
  `address` varchar(500) NOT NULL,
  `logo_path` varchar(512),
  `cover_path` varchar(512),
  `gallery_paths` json NOT NULL DEFAULT (JSON_ARRAY()),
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
  CONSTRAINT `pk_service_applications` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_apps_user` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_apps_province` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_service_apps_city` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_service_apps_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_apps_profile` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_service_apps_user_status` ON `service_applications` (`user_id`, `status`);

--> statement-breakpoint

CREATE INDEX `ix_service_apps_status_created` ON `service_applications` (`status`, `created_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_apps_profile` ON `service_applications` (`service_profile_id`);

--> statement-breakpoint

CREATE TABLE `service_equipment_outages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `service_profile_id` bigint unsigned NOT NULL,
  `starts_at` timestamp(3) NOT NULL,
  `ends_at` timestamp(3) NOT NULL,
  `status` enum('ACTIVE','RESOLVED','CANCELLED') NOT NULL DEFAULT 'ACTIVE',
  `reason` text,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_equipment_outages` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_outages_profile` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_service_equipment_outages_profile_status` ON `service_equipment_outages` (`service_profile_id`, `status`, `starts_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_equipment_outages_range` ON `service_equipment_outages` (`service_profile_id`, `starts_at`, `ends_at`);

--> statement-breakpoint

CREATE TABLE `service_availability_slots` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `service_profile_id` bigint unsigned NOT NULL,
  `starts_at` timestamp(3) NOT NULL,
  `ends_at` timestamp(3) NOT NULL,
  `status` enum('FREE','HELD','BOOKED','BLOCKED') NOT NULL DEFAULT 'FREE',
  `held_by_quote_id` bigint unsigned,
  `booked_by_request_id` bigint unsigned,
  `outage_id` bigint unsigned,
  `note` varchar(500),
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_availability_slots` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_slots_profile` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_slots_outage` FOREIGN KEY (`outage_id`) REFERENCES `service_equipment_outages`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_service_availability_slots_profile_range` ON `service_availability_slots` (`service_profile_id`, `starts_at`, `ends_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_availability_slots_profile_status` ON `service_availability_slots` (`service_profile_id`, `status`, `deleted_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_availability_slots_free_public` ON `service_availability_slots` (`service_profile_id`, `status`, `starts_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_availability_slots_held_quote` ON `service_availability_slots` (`held_by_quote_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_availability_slots_booked_request` ON `service_availability_slots` (`booked_by_request_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_availability_slots_outage` ON `service_availability_slots` (`outage_id`);

--> statement-breakpoint

CREATE TABLE `service_offerings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `service_profile_id` bigint unsigned NOT NULL,
  `category` enum('DRONE','COMBINE','TRACTOR_SERVICE','FIELD_LABOR','LAB','VET_CLINIC','CONSULTING','TRANSPORT','PACKING_MOBILE','OTHER') NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text,
  `status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `is_available` tinyint(1) NOT NULL DEFAULT true,
  `includes_operator` tinyint(1) NOT NULL DEFAULT true,
  `pricing_basis` enum('PER_HECTARE','PER_HOUR','PER_DAY','FIXED','PER_JOB') NOT NULL DEFAULT 'PER_HECTARE',
  `price_rate` decimal(18,2),
  `price_negotiable` tinyint(1) NOT NULL DEFAULT false,
  `currency` varchar(8) NOT NULL DEFAULT 'IRR',
  `specialty_json` json NOT NULL DEFAULT (JSON_OBJECT()),
  `sort_order` int NOT NULL DEFAULT 0,
  `published_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_offerings` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_offerings_profile` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_service_offerings_profile_status` ON `service_offerings` (`service_profile_id`, `status`, `deleted_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_offerings_category_status` ON `service_offerings` (`category`, `status`, `is_available`, `deleted_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_offerings_published` ON `service_offerings` (`status`, `published_at`);

--> statement-breakpoint

CREATE TABLE `service_offering_media` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `offering_id` bigint unsigned NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_offering_media` PRIMARY KEY (`id`),
  CONSTRAINT `fk_som_offering` FOREIGN KEY (`offering_id`) REFERENCES `service_offerings`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_som_offering_sort` ON `service_offering_media` (`offering_id`, `sort_order`);

--> statement-breakpoint

CREATE TABLE `service_presence` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `service_profile_id` bigint unsigned NOT NULL,
  `category` enum('DRONE','COMBINE','TRACTOR_SERVICE','FIELD_LABOR','LAB','VET_CLINIC','CONSULTING','TRANSPORT','PACKING_MOBILE','OTHER') NOT NULL,
  `latitude` decimal(10,7) NOT NULL,
  `longitude` decimal(10,7) NOT NULL,
  `accuracy_m` decimal(8,2),
  `heading` decimal(6,2),
  `speed_kmh` decimal(8,2),
  `status` enum('AVAILABLE','BUSY','OFFLINE') NOT NULL DEFAULT 'AVAILABLE',
  `source` enum('APP','MANUAL','JOB') NOT NULL DEFAULT 'APP',
  `geohash` varchar(16),
  `active_request_id` bigint unsigned,
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `pk_service_presence` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_presence_profile` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE UNIQUE INDEX `uk_service_presence_profile` ON `service_presence` (`service_profile_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_presence_map` ON `service_presence` (`category`, `status`, `updated_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_presence_geohash` ON `service_presence` (`geohash`, `category`);

--> statement-breakpoint

CREATE INDEX `ix_service_presence_active_request` ON `service_presence` (`active_request_id`);

--> statement-breakpoint

CREATE TABLE `service_requests` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `public_id` char(36) NOT NULL,
  `requester_user_id` bigint unsigned NOT NULL,
  `category` enum('DRONE','COMBINE','TRACTOR_SERVICE','FIELD_LABOR','LAB','VET_CLINIC','CONSULTING','TRANSPORT','PACKING_MOBILE','OTHER') NOT NULL,
  `kind` enum('OPEN_REQUEST','DIRECT_INQUIRY') NOT NULL DEFAULT 'OPEN_REQUEST',
  `target_service_profile_id` bigint unsigned,
  `target_offering_id` bigint unsigned,
  `title` varchar(255) NOT NULL,
  `description` text,
  `province_id` int unsigned,
  `city_id` int unsigned,
  `job_latitude` decimal(10,7),
  `job_longitude` decimal(10,7),
  `job_address` varchar(500),
  `window_from` timestamp(3) NULL,
  `window_to` timestamp(3) NULL,
  `window_flexible` tinyint(1) NOT NULL DEFAULT false,
  `area_hectare` decimal(12,3),
  `estimated_duration_hours` decimal(10,2),
  `preferred_pricing_basis` enum('PER_HECTARE','PER_HOUR','PER_DAY','FIXED','PER_JOB'),
  `budget_amount` decimal(18,2),
  `specialty_json` json NOT NULL DEFAULT (JSON_OBJECT()),
  `status` enum('DRAFT','PENDING_ADMIN','OPEN','QUOTED','ACCEPTED','DELAYED','IN_PROGRESS','COMPLETED','CANCELLED','EXPIRED') NOT NULL DEFAULT 'OPEN',
  `approval_status` enum('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'APPROVED',
  `accepted_quote_id` bigint unsigned,
  `accepted_service_profile_id` bigint unsigned,
  `booked_slot_id` bigint unsigned,
  `deadline_at` timestamp(3) NULL,
  `expires_at` timestamp(3) NULL,
  `started_at` timestamp(3) NULL,
  `completed_at` timestamp(3) NULL,
  `cancelled_at` timestamp(3) NULL,
  `cancel_reason` text,
  `cancelled_by` enum('REQUESTER','PROVIDER') NULL,
  `delayed_at` timestamp(3) NULL,
  `delay_note` text,
  `quote_count` int unsigned NOT NULL DEFAULT 0,
  `requester_unread` tinyint(1) NOT NULL DEFAULT false,
  `provider_unread` tinyint(1) NOT NULL DEFAULT false,
  `requester_deleted_at` timestamp(3) NULL,
  `provider_deleted_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_requests` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_requests_requester` FOREIGN KEY (`requester_user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_target_profile` FOREIGN KEY (`target_service_profile_id`) REFERENCES `service_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_accepted_profile` FOREIGN KEY (`accepted_service_profile_id`) REFERENCES `service_profiles`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_target_offering` FOREIGN KEY (`target_offering_id`) REFERENCES `service_offerings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_province` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_city` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE UNIQUE INDEX `uk_service_requests_public_id` ON `service_requests` (`public_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_requester` ON `service_requests` (`requester_user_id`, `status`, `deleted_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_category_status` ON `service_requests` (`category`, `status`, `created_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_kind_status` ON `service_requests` (`kind`, `status`, `created_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_target_profile` ON `service_requests` (`target_service_profile_id`, `kind`, `status`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_accepted_profile` ON `service_requests` (`accepted_service_profile_id`, `status`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_target_offering` ON `service_requests` (`target_offering_id`, `status`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_admin` ON `service_requests` (`approval_status`, `status`, `created_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_deadline` ON `service_requests` (`status`, `deadline_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_job_geo` ON `service_requests` (`category`, `status`, `job_latitude`, `job_longitude`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_booked_slot` ON `service_requests` (`booked_slot_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_requests_window` ON `service_requests` (`status`, `window_from`, `window_to`);

--> statement-breakpoint

CREATE TABLE `service_request_media` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_request_media` PRIMARY KEY (`id`),
  CONSTRAINT `fk_srm_request` FOREIGN KEY (`request_id`) REFERENCES `service_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_srm_request_sort` ON `service_request_media` (`request_id`, `sort_order`);

--> statement-breakpoint

CREATE TABLE `service_quotes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `service_profile_id` bigint unsigned NOT NULL,
  `offering_id` bigint unsigned,
  `price` decimal(18,2) NOT NULL,
  `pricing_basis` enum('PER_HECTARE','PER_HOUR','PER_DAY','FIXED','PER_JOB') NOT NULL DEFAULT 'PER_JOB',
  `currency` varchar(8) NOT NULL DEFAULT 'IRR',
  `proposed_window_from` timestamp(3) NULL,
  `proposed_window_to` timestamp(3) NULL,
  `availability_slot_id` bigint unsigned,
  `includes_operator` tinyint(1) NOT NULL DEFAULT true,
  `message` text,
  `specialty_json` json NOT NULL DEFAULT (JSON_OBJECT()),
  `status` enum('PENDING','ACCEPTED','REJECTED','WITHDRAWN') NOT NULL DEFAULT 'PENDING',
  `accepted_at` timestamp(3) NULL,
  `rejected_at` timestamp(3) NULL,
  `withdrawn_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_quotes` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_quotes_request` FOREIGN KEY (`request_id`) REFERENCES `service_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_quotes_profile` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_quotes_offering` FOREIGN KEY (`offering_id`) REFERENCES `service_offerings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_service_quotes_request_status` ON `service_quotes` (`request_id`, `status`);

--> statement-breakpoint

CREATE INDEX `ix_service_quotes_profile` ON `service_quotes` (`service_profile_id`, `status`, `created_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_quotes_offering` ON `service_quotes` (`offering_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_quotes_request_profile` ON `service_quotes` (`request_id`, `service_profile_id`);

--> statement-breakpoint

CREATE INDEX `ix_service_quotes_availability_slot` ON `service_quotes` (`availability_slot_id`);

--> statement-breakpoint

CREATE TABLE `service_quote_media` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `quote_id` bigint unsigned NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  CONSTRAINT `pk_service_quote_media` PRIMARY KEY (`id`),
  CONSTRAINT `fk_sqm_quote` FOREIGN KEY (`quote_id`) REFERENCES `service_quotes`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_sqm_quote_sort` ON `service_quote_media` (`quote_id`, `sort_order`);

--> statement-breakpoint

CREATE TABLE `service_job_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `quote_id` bigint unsigned,
  `actor_user_id` bigint unsigned,
  `from_status` enum('DRAFT','PENDING_ADMIN','OPEN','QUOTED','ACCEPTED','DELAYED','IN_PROGRESS','COMPLETED','CANCELLED','EXPIRED'),
  `to_status` enum('DRAFT','PENDING_ADMIN','OPEN','QUOTED','ACCEPTED','DELAYED','IN_PROGRESS','COMPLETED','CANCELLED','EXPIRED') NOT NULL,
  `note` text,
  `metadata` json,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT `pk_service_job_events` PRIMARY KEY (`id`),
  CONSTRAINT `fk_service_job_events_request` FOREIGN KEY (`request_id`) REFERENCES `service_requests`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_job_events_quote` FOREIGN KEY (`quote_id`) REFERENCES `service_quotes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_job_events_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
);

--> statement-breakpoint

CREATE INDEX `ix_service_job_events_request` ON `service_job_events` (`request_id`, `created_at`);

--> statement-breakpoint

CREATE INDEX `ix_service_job_events_actor` ON `service_job_events` (`actor_user_id`, `created_at`);
