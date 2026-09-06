-- Align legacy draft service_requests / service_quotes with Drizzle (0078).
-- Tables are empty in Phase 0 local DBs; recreate to avoid column rename hell.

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

SET FOREIGN_KEY_CHECKS = 1;
--> statement-breakpoint

CREATE TABLE `service_requests` (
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

CREATE TABLE `service_request_media` (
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

CREATE TABLE `service_quotes` (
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

CREATE TABLE `service_quote_media` (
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

CREATE TABLE `service_job_events` (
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
