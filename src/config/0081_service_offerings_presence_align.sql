-- Align partial/legacy service_offerings + service_presence with Drizzle (0078).
-- Live DBs created an earlier draft of these tables (CREATE IF NOT EXISTS skipped 0078 DDL).

-- ── service_offerings ───────────────────────────────────────────────────────
ALTER TABLE `service_offerings`
  ADD COLUMN `price_negotiable` tinyint(1) NOT NULL DEFAULT 0;
--> statement-breakpoint

ALTER TABLE `service_offerings`
  ADD COLUMN `base_latitude` decimal(10,7) NULL;
--> statement-breakpoint

ALTER TABLE `service_offerings`
  ADD COLUMN `base_longitude` decimal(10,7) NULL;
--> statement-breakpoint

ALTER TABLE `service_offerings`
  ADD COLUMN `base_address` varchar(500) NULL;
--> statement-breakpoint

ALTER TABLE `service_offerings`
  ADD COLUMN `sort_order` int NOT NULL DEFAULT 0;
--> statement-breakpoint

ALTER TABLE `service_offerings`
  MODIFY `currency` varchar(8) NOT NULL DEFAULT 'IRR';
--> statement-breakpoint

UPDATE `service_offerings`
SET `base_latitude` = `latitude`
WHERE `base_latitude` IS NULL AND `latitude` IS NOT NULL;
--> statement-breakpoint

UPDATE `service_offerings`
SET `base_longitude` = `longitude`
WHERE `base_longitude` IS NULL AND `longitude` IS NOT NULL;
--> statement-breakpoint

UPDATE `service_offerings`
SET `base_address` = `address`
WHERE (`base_address` IS NULL OR `base_address` = '') AND `address` IS NOT NULL;
--> statement-breakpoint

-- Legacy drafts had latitude/longitude/address; fresh DBs never did.
-- Migrate runner skips Unknown-column errors on these UPDATEs/DROPs.
ALTER TABLE `service_offerings`
  DROP COLUMN `latitude`;
--> statement-breakpoint

ALTER TABLE `service_offerings`
  DROP COLUMN `longitude`;
--> statement-breakpoint

ALTER TABLE `service_offerings`
  DROP COLUMN `address`;
--> statement-breakpoint

ALTER TABLE `service_offerings`
  DROP COLUMN `share_live_location`;
--> statement-breakpoint

-- ── service_presence (legacy PK=offering_id / presence_status) ───────────────
-- Empty in local Phase 0 DBs; recreate to match schema.
DROP TABLE IF EXISTS `service_presence`;
--> statement-breakpoint

CREATE TABLE `service_presence` (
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
