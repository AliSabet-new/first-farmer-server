-- Service provider calendar MVP: availability slots, equipment outages,
-- DELAYED job status, quote↔slot links. (No fleet / unitId yet.)

CREATE TABLE IF NOT EXISTS `service_equipment_outages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `business_id` bigint unsigned NOT NULL,
  `starts_at` timestamp(3) NOT NULL,
  `ends_at` timestamp(3) NOT NULL,
  `status` enum('ACTIVE','RESOLVED','CANCELLED') NOT NULL DEFAULT 'ACTIVE',
  `reason` text,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_service_equipment_outages_business_status` (`business_id`,`status`,`starts_at`),
  KEY `ix_service_equipment_outages_range` (`business_id`,`starts_at`,`ends_at`),
  CONSTRAINT `fk_service_equipment_outages_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `service_availability_slots` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `business_id` bigint unsigned NOT NULL,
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
  PRIMARY KEY (`id`),
  KEY `ix_service_availability_slots_business_range` (`business_id`,`starts_at`,`ends_at`),
  KEY `ix_service_availability_slots_business_status` (`business_id`,`status`,`deleted_at`),
  KEY `ix_service_availability_slots_held_quote` (`held_by_quote_id`),
  KEY `ix_service_availability_slots_booked_request` (`booked_by_request_id`),
  KEY `ix_service_availability_slots_outage` (`outage_id`),
  CONSTRAINT `fk_service_availability_slots_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_service_availability_slots_outage` FOREIGN KEY (`outage_id`) REFERENCES `service_equipment_outages` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

ALTER TABLE `service_requests`
  MODIFY COLUMN `status` enum(
    'DRAFT',
    'PENDING_ADMIN',
    'OPEN',
    'QUOTED',
    'ACCEPTED',
    'DELAYED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'EXPIRED'
  ) NOT NULL DEFAULT 'OPEN';
--> statement-breakpoint

ALTER TABLE `service_job_events`
  MODIFY COLUMN `from_status` enum(
    'DRAFT',
    'PENDING_ADMIN',
    'OPEN',
    'QUOTED',
    'ACCEPTED',
    'DELAYED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'EXPIRED'
  ) NULL;
--> statement-breakpoint

ALTER TABLE `service_job_events`
  MODIFY COLUMN `to_status` enum(
    'DRAFT',
    'PENDING_ADMIN',
    'OPEN',
    'QUOTED',
    'ACCEPTED',
    'DELAYED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
    'EXPIRED'
  ) NOT NULL;
--> statement-breakpoint

ALTER TABLE `service_requests`
  ADD COLUMN `window_flexible` tinyint(1) NOT NULL DEFAULT 0 AFTER `window_to`,
  ADD COLUMN `booked_slot_id` bigint unsigned NULL AFTER `accepted_quote_id`,
  ADD COLUMN `delayed_at` timestamp(3) NULL AFTER `cancel_reason`,
  ADD COLUMN `delay_note` text NULL AFTER `delayed_at`,
  ADD KEY `ix_service_requests_booked_slot` (`booked_slot_id`),
  ADD KEY `ix_service_requests_window` (`status`,`window_from`,`window_to`);
--> statement-breakpoint

ALTER TABLE `service_quotes`
  ADD COLUMN `availability_slot_id` bigint unsigned NULL AFTER `proposed_window_to`,
  ADD KEY `ix_service_quotes_availability_slot` (`availability_slot_id`);
--> statement-breakpoint

ALTER TABLE `service_presence`
  MODIFY COLUMN `source` enum('APP','MANUAL','JOB') NOT NULL DEFAULT 'APP';
