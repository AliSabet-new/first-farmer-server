-- Greenhouse service category plus nursery inventory and capacity pools.

ALTER TABLE `service_offerings`
  MODIFY COLUMN `category` enum('DRONE','COMBINE','TRACTOR_SERVICE','FIELD_LABOR','LAB','VET_CLINIC','CONSULTING','TRANSPORT','PACKING_MOBILE','OTHER','GREENHOUSE') NOT NULL;
--> statement-breakpoint
ALTER TABLE `service_presence`
  MODIFY COLUMN `category` enum('DRONE','COMBINE','TRACTOR_SERVICE','FIELD_LABOR','LAB','VET_CLINIC','CONSULTING','TRANSPORT','PACKING_MOBILE','OTHER','GREENHOUSE') NOT NULL;
--> statement-breakpoint
ALTER TABLE `service_requests`
  MODIFY COLUMN `category` enum('DRONE','COMBINE','TRACTOR_SERVICE','FIELD_LABOR','LAB','VET_CLINIC','CONSULTING','TRANSPORT','PACKING_MOBILE','OTHER','GREENHOUSE') NOT NULL;
--> statement-breakpoint
CREATE TABLE `greenhouse_inventory_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `service_profile_id` bigint unsigned NOT NULL,
  `crop` varchar(120) NOT NULL,
  `variety` varchar(120) DEFAULT NULL,
  `plant_kind` enum('SEEDLING','SAPLING','POTTED_PLANT') NOT NULL,
  `stage` enum('SEEDLING','READY_FOR_TRANSPLANT') NOT NULL,
  `unit` enum('TRAY','PLANT','POT') NOT NULL,
  `cells_per_tray` int unsigned DEFAULT NULL,
  `quantity` decimal(15,2) NOT NULL,
  `reserved_quantity` decimal(15,2) NOT NULL DEFAULT '0.00',
  `ready_from` timestamp(3) NULL DEFAULT NULL,
  `notes` text,
  `price_amount` decimal(18,2) DEFAULT NULL,
  `visibility` enum('PUBLIC','HIDDEN') NOT NULL DEFAULT 'PUBLIC',
  `listing_status` enum('ACTIVE','DEPLETED','WITHDRAWN') NOT NULL DEFAULT 'ACTIVE',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_gh_inventory_profile_status` (`service_profile_id`,`listing_status`,`visibility`),
  KEY `ix_gh_inventory_crop_stage` (`crop`,`stage`,`listing_status`),
  CONSTRAINT `greenhouse_inventory_items_profile_fk` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint
CREATE TABLE `greenhouse_capacity_pools` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `service_profile_id` bigint unsigned NOT NULL,
  `intent` enum('RESERVE_CAPACITY','RENT_SPACE') NOT NULL,
  `crop` varchar(120) DEFAULT NULL,
  `variety` varchar(120) DEFAULT NULL,
  `unit` varchar(16) NOT NULL,
  `total_amount` decimal(15,2) NOT NULL,
  `reserved_amount` decimal(15,2) NOT NULL DEFAULT '0.00',
  `window_from` timestamp(3) NULL DEFAULT NULL,
  `window_to` timestamp(3) NULL DEFAULT NULL,
  `notes` text,
  `visibility` enum('PUBLIC','HIDDEN') NOT NULL DEFAULT 'PUBLIC',
  `status` enum('OPEN','CLOSED') NOT NULL DEFAULT 'OPEN',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ix_gh_capacity_profile_status` (`service_profile_id`,`status`,`visibility`),
  KEY `ix_gh_capacity_crop` (`crop`,`status`),
  CONSTRAINT `greenhouse_capacity_pools_profile_fk` FOREIGN KEY (`service_profile_id`) REFERENCES `service_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
