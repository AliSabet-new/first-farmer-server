ALTER TABLE `notifications` MODIFY COLUMN `type` enum('ORDER','ORDER_STATUS','PAYMENT','VENDOR_APPROVAL','PRODUCT_APPROVAL','LISTING_APPROVAL','COMMENT_APPROVAL','RATING','SYSTEM','PROMOTION','MESSAGE','BUSINESS_APPROVAL','MARKETPLACE_REQUEST','MARKETPLACE_PROPOSAL','EQUIPMENT_REQUEST','EQUIPMENT_QUOTE') NOT NULL;--> statement-breakpoint
ALTER TABLE `user_saved_items` MODIFY COLUMN `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','SERVICE_REQUEST','FEED_ITEM','ARTICLE','BUSINESS','PRODUCT_OFFER','MARKETPLACE_REQUEST','EQUIPMENT_OFFERING') NOT NULL;--> statement-breakpoint
ALTER TABLE `track_events` MODIFY COLUMN `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','SERVICE_REQUEST','MARKET_HUB','BUSINESS','PRODUCT_OFFER','MARKETPLACE_REQUEST','EQUIPMENT_OFFERING') NOT NULL;--> statement-breakpoint
ALTER TABLE `entity_metrics` MODIFY COLUMN `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','SERVICE_REQUEST','MARKET_HUB','BUSINESS','PRODUCT_OFFER','MARKETPLACE_REQUEST','EQUIPMENT_OFFERING') NOT NULL;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` MODIFY COLUMN `equipment_type_id` int unsigned;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `equipment_kind` enum('DRONE','COMBINE') NOT NULL DEFAULT 'DRONE';--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `visibility` enum('OPEN_BID','DIRECT') NOT NULL DEFAULT 'OPEN_BID';--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `mode` enum('SERVICE','RENTAL') NOT NULL DEFAULT 'SERVICE';--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `target_business_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `target_offering_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `province_id` int unsigned;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `latitude` decimal(10,7);--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `longitude` decimal(10,7);--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `radius_km` decimal(8,2);--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `acreage_hectares` decimal(12,2);--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `crop` varchar(120);--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `operation_type` enum('SPRAYING','SEEDING','MONITORING','MAPPING','OTHER');--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `rental_days` int unsigned;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD `requires_operator` boolean NOT NULL DEFAULT true;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD CONSTRAINT `equipment_service_requests_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_esr_kind_status` ON `equipment_service_requests` (`equipment_kind`,`status`);--> statement-breakpoint
CREATE INDEX `ix_esr_target_business` ON `equipment_service_requests` (`target_business_id`);--> statement-breakpoint
CREATE INDEX `ix_esr_coords` ON `equipment_service_requests` (`latitude`,`longitude`);--> statement-breakpoint
ALTER TABLE `equipment_service_quotes` ADD `business_id` bigint unsigned;--> statement-breakpoint
ALTER TABLE `equipment_service_quotes` ADD `offering_id` bigint unsigned;--> statement-breakpoint
CREATE INDEX `ix_esq_business_id` ON `equipment_service_quotes` (`business_id`);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `contact_email` varchar(255);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `website_url` varchar(512);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `instagram_url` varchar(512);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `telegram_url` varchar(512);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `address_line` varchar(500);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `latitude` decimal(10,7);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `longitude` decimal(10,7);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `service_radius_km` decimal(8,2);--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `operating_hours` text;--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `offered_services` json DEFAULT ('[]');--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `years_of_experience` int unsigned;--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `licenses_notes` text;--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `insurance_notes` text;--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD `equipment_capabilities` json DEFAULT ('[]');--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `contact_email` varchar(255);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `website_url` varchar(512);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `instagram_url` varchar(512);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `telegram_url` varchar(512);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `address_line` varchar(500);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `latitude` decimal(10,7);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `longitude` decimal(10,7);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `service_radius_km` decimal(8,2);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `operating_hours` text;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `offered_services` json DEFAULT ('[]');--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `years_of_experience` int unsigned;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `licenses_notes` text;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `insurance_notes` text;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `equipment_capabilities` json DEFAULT ('[]');--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `gallery_paths` json DEFAULT ('[]');--> statement-breakpoint
CREATE INDEX `ix_business_profiles_coords` ON `business_profiles` (`latitude`,`longitude`);--> statement-breakpoint
CREATE TABLE `business_equipment_offerings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`business_id` bigint unsigned NOT NULL,
	`equipment_kind` enum('DRONE','COMBINE') NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text,
	`modes` json NOT NULL DEFAULT ('["SERVICE"]'),
	`latitude` decimal(10,7) NOT NULL,
	`longitude` decimal(10,7) NOT NULL,
	`province_id` int unsigned,
	`city_id` int unsigned,
	`service_radius_km` decimal(8,2),
	`pricing_basis` enum('PER_HECTARE','PER_HOUR','PER_DAY','FIXED') NOT NULL DEFAULT 'PER_HECTARE',
	`price_rate` decimal(15,2) NOT NULL,
	`includes_operator` boolean NOT NULL DEFAULT true,
	`is_available` boolean NOT NULL DEFAULT true,
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
	`brand` varchar(100),
	`model` varchar(100),
	`manufacture_year` smallint unsigned,
	`drone_flight_hours` int unsigned,
	`payload_kg` int unsigned,
	`tank_capacity_l` decimal(10,2),
	`coverage_hectares_per_hour` decimal(10,2),
	`operation_types` json DEFAULT ('[]'),
	`certification_notes` text,
	`operating_hours` int unsigned,
	`horsepower` int unsigned,
	`header_width_m` decimal(8,2),
	`supported_crops` json DEFAULT ('[]'),
	`grain_capacity_kg` int unsigned,
	`images` json NOT NULL DEFAULT ('[]'),
	`metadata` json,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `business_equipment_offerings_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
ALTER TABLE `business_equipment_offerings` ADD CONSTRAINT `fk_beo_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `business_equipment_offerings` ADD CONSTRAINT `business_equipment_offerings_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `business_equipment_offerings` ADD CONSTRAINT `business_equipment_offerings_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_beo_business` ON `business_equipment_offerings` (`business_id`,`status`);--> statement-breakpoint
CREATE INDEX `ix_beo_kind_status` ON `business_equipment_offerings` (`equipment_kind`,`status`,`is_available`);--> statement-breakpoint
CREATE INDEX `ix_beo_coords` ON `business_equipment_offerings` (`latitude`,`longitude`);--> statement-breakpoint
CREATE INDEX `ix_beo_city` ON `business_equipment_offerings` (`city_id`);--> statement-breakpoint
INSERT INTO `equipment_types` (`kind`, `name`, `slug`, `sort_order`, `is_active`)
SELECT 'DRONE', 'پهپاد / درون', 'drone', 10, true
WHERE NOT EXISTS (SELECT 1 FROM `equipment_types` WHERE `slug` = 'drone');--> statement-breakpoint
INSERT INTO `equipment_types` (`kind`, `name`, `slug`, `sort_order`, `is_active`)
SELECT 'COMBINE', 'کمباین', 'combine', 20, true
WHERE NOT EXISTS (SELECT 1 FROM `equipment_types` WHERE `slug` = 'combine');
