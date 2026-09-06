-- Service providers stack — farm work / operated capacity (not goods EQUIPMENT).
-- See docs/service-providers-workflow-plan.md

ALTER TABLE `business_applications`
  MODIFY `kind` enum('PRODUCT','INPUTS','EQUIPMENT','SERVICE') NOT NULL;
--> statement-breakpoint

ALTER TABLE `supplier_rfp_credit_ledger`
  MODIFY `stack_kind` enum('PRODUCT','INPUTS','EQUIPMENT','SERVICE') NULL;
--> statement-breakpoint

ALTER TABLE `conversations`
  MODIFY `context_type` enum(
    'NONE',
    'CLASSIFIED',
    'OWNER_PRODUCT',
    'PRODUCT_SUPPLY',
    'INPUTS_SUPPLY',
    'EQUIPMENT_SUPPLY',
    'SERVICE_REQUEST'
  ) NOT NULL DEFAULT 'NONE';
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_business_profiles` (
  `business_id` bigint unsigned NOT NULL,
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
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`business_id`),
  KEY `ix_service_business_profiles_city` (`city_id`),
  KEY `ix_service_business_profiles_status` (`status`),
  CONSTRAINT `pk_service_business_profiles` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_bp_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_bp_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_offerings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `business_id` bigint unsigned NOT NULL,
  `category` enum(
    'DRONE',
    'COMBINE',
    'TRACTOR_SERVICE',
    'FIELD_LABOR',
    'LAB',
    'VET_CLINIC',
    'CONSULTING',
    'TRANSPORT',
    'PACKING_MOBILE',
    'OTHER'
  ) NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text,
  `modes` json NOT NULL,
  `status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `is_available` tinyint(1) NOT NULL DEFAULT 1,
  `includes_operator` tinyint(1) NOT NULL DEFAULT 1,
  `pricing_basis` enum('PER_HECTARE','PER_HOUR','PER_DAY','FIXED','PER_JOB') NOT NULL DEFAULT 'PER_HECTARE',
  `price_rate` decimal(18,2),
  `price_negotiable` tinyint(1) NOT NULL DEFAULT 0,
  `currency` varchar(8) NOT NULL DEFAULT 'IRR',
  `province_id` int unsigned,
  `city_id` int unsigned,
  `base_latitude` decimal(10,7),
  `base_longitude` decimal(10,7),
  `base_address` varchar(500),
  `service_radius_km` int unsigned,
  `specialty_json` json NOT NULL,
  `sort_order` int NOT NULL DEFAULT 0,
  `published_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_service_offerings_business_status` (`business_id`,`status`,`deleted_at`),
  KEY `ix_service_offerings_category_status` (`category`,`status`,`is_available`,`deleted_at`),
  KEY `ix_service_offerings_city` (`city_id`,`status`),
  KEY `ix_service_offerings_published` (`status`,`published_at`),
  CONSTRAINT `fk_service_offerings_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_offerings_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_offerings_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_offering_media` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `offering_id` bigint unsigned NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_som_offering_sort` (`offering_id`,`sort_order`),
  CONSTRAINT `fk_service_offering_media_offering` FOREIGN KEY (`offering_id`) REFERENCES `service_offerings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_presence` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `offering_id` bigint unsigned NOT NULL,
  `business_id` bigint unsigned NOT NULL,
  `category` enum(
    'DRONE',
    'COMBINE',
    'TRACTOR_SERVICE',
    'FIELD_LABOR',
    'LAB',
    'VET_CLINIC',
    'CONSULTING',
    'TRANSPORT',
    'PACKING_MOBILE',
    'OTHER'
  ) NOT NULL,
  `latitude` decimal(10,7) NOT NULL,
  `longitude` decimal(10,7) NOT NULL,
  `accuracy_m` decimal(8,2),
  `heading` decimal(6,2),
  `speed_kmh` decimal(8,2),
  `status` enum('AVAILABLE','BUSY','OFFLINE') NOT NULL DEFAULT 'AVAILABLE',
  `source` enum('APP','MANUAL') NOT NULL DEFAULT 'APP',
  `geohash` varchar(16),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_service_presence_offering` (`offering_id`),
  KEY `ix_service_presence_map` (`category`,`status`,`updated_at`),
  KEY `ix_service_presence_business` (`business_id`,`updated_at`),
  KEY `ix_service_presence_geohash` (`geohash`,`category`),
  CONSTRAINT `fk_service_presence_offering` FOREIGN KEY (`offering_id`) REFERENCES `service_offerings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_presence_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_requests` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `public_id` char(36) NOT NULL,
  `requester_user_id` bigint unsigned NOT NULL,
  `category` enum(
    'DRONE',
    'COMBINE',
    'TRACTOR_SERVICE',
    'FIELD_LABOR',
    'LAB',
    'VET_CLINIC',
    'CONSULTING',
    'TRANSPORT',
    'PACKING_MOBILE',
    'OTHER'
  ) NOT NULL,
  `visibility` enum('OPEN','DIRECT') NOT NULL DEFAULT 'OPEN',
  `target_business_id` bigint unsigned,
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
  `area_hectare` decimal(12,3),
  `estimated_duration_hours` decimal(10,2),
  `preferred_pricing_basis` enum('PER_HECTARE','PER_HOUR','PER_DAY','FIXED','PER_JOB'),
  `budget_amount` decimal(18,2),
  `specialty_json` json NOT NULL,
  `status` enum(
    'DRAFT',
    'PENDING_ADMIN',
    'OPEN',
    'QUOTED',
    'ACCEPTED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'EXPIRED'
  ) NOT NULL DEFAULT 'OPEN',
  `approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'APPROVED',
  `accepted_quote_id` bigint unsigned,
  `deadline_at` timestamp(3) NULL,
  `expires_at` timestamp(3) NULL,
  `started_at` timestamp(3) NULL,
  `completed_at` timestamp(3) NULL,
  `cancelled_at` timestamp(3) NULL,
  `cancel_reason` text,
  `quote_count` int unsigned NOT NULL DEFAULT 0,
  `requester_unread` tinyint(1) NOT NULL DEFAULT 0,
  `provider_unread` tinyint(1) NOT NULL DEFAULT 0,
  `requester_deleted_at` timestamp(3) NULL,
  `provider_deleted_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_service_requests_public_id` (`public_id`),
  KEY `ix_service_requests_requester` (`requester_user_id`,`status`,`deleted_at`),
  KEY `ix_service_requests_category_status` (`category`,`status`,`created_at`),
  KEY `ix_service_requests_target_business` (`target_business_id`,`status`),
  KEY `ix_service_requests_target_offering` (`target_offering_id`,`status`),
  KEY `ix_service_requests_admin` (`approval_status`,`status`,`created_at`),
  KEY `ix_service_requests_deadline` (`status`,`deadline_at`),
  KEY `ix_service_requests_job_geo` (`category`,`status`,`job_latitude`,`job_longitude`),
  CONSTRAINT `fk_service_requests_requester` FOREIGN KEY (`requester_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_target_business` FOREIGN KEY (`target_business_id`) REFERENCES `business_profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_target_offering` FOREIGN KEY (`target_offering_id`) REFERENCES `service_offerings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_requests_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_request_media` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_srm_request_sort` (`request_id`,`sort_order`),
  CONSTRAINT `fk_service_request_media_request` FOREIGN KEY (`request_id`) REFERENCES `service_requests` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_quotes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `business_id` bigint unsigned NOT NULL,
  `offering_id` bigint unsigned,
  `price` decimal(18,2) NOT NULL,
  `pricing_basis` enum('PER_HECTARE','PER_HOUR','PER_DAY','FIXED','PER_JOB') NOT NULL DEFAULT 'PER_JOB',
  `currency` varchar(8) NOT NULL DEFAULT 'IRR',
  `proposed_window_from` timestamp(3) NULL,
  `proposed_window_to` timestamp(3) NULL,
  `includes_operator` tinyint(1) NOT NULL DEFAULT 1,
  `message` text,
  `specialty_json` json NOT NULL,
  `status` enum('PENDING','ACCEPTED','REJECTED','WITHDRAWN') NOT NULL DEFAULT 'PENDING',
  `accepted_at` timestamp(3) NULL,
  `rejected_at` timestamp(3) NULL,
  `withdrawn_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_service_quotes_request_status` (`request_id`,`status`),
  KEY `ix_service_quotes_business` (`business_id`,`status`,`created_at`),
  KEY `ix_service_quotes_offering` (`offering_id`),
  KEY `ix_service_quotes_request_business` (`request_id`,`business_id`),
  CONSTRAINT `fk_service_quotes_request` FOREIGN KEY (`request_id`) REFERENCES `service_requests` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_quotes_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_quotes_offering` FOREIGN KEY (`offering_id`) REFERENCES `service_offerings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_quote_media` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `quote_id` bigint unsigned NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_sqm_quote_sort` (`quote_id`,`sort_order`),
  CONSTRAINT `fk_service_quote_media_quote` FOREIGN KEY (`quote_id`) REFERENCES `service_quotes` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_job_events` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `quote_id` bigint unsigned,
  `actor_user_id` bigint unsigned,
  `from_status` enum(
    'DRAFT',
    'PENDING_ADMIN',
    'OPEN',
    'QUOTED',
    'ACCEPTED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'EXPIRED'
  ),
  `to_status` enum(
    'DRAFT',
    'PENDING_ADMIN',
    'OPEN',
    'QUOTED',
    'ACCEPTED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'EXPIRED'
  ) NOT NULL,
  `note` text,
  `metadata` json,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ix_service_job_events_request` (`request_id`,`created_at`),
  KEY `ix_service_job_events_actor` (`actor_user_id`,`created_at`),
  CONSTRAINT `fk_service_job_events_request` FOREIGN KEY (`request_id`) REFERENCES `service_requests` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_job_events_quote` FOREIGN KEY (`quote_id`) REFERENCES `service_quotes` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_service_job_events_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
