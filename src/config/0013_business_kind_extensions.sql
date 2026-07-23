-- First-class business kind + 1:1 type-detail profiles (thin core, no fat sparse table).

ALTER TABLE `business_profiles`
  ADD `kind` enum('SUPPLIER','DRONE','COMBINE') NOT NULL DEFAULT 'SUPPLIER';
--> statement-breakpoint

UPDATE `business_profiles` bp
INNER JOIN `supplier_applications` sa ON sa.id = bp.source_application_id
SET bp.kind = sa.application_category;
--> statement-breakpoint

UPDATE `business_profiles`
SET `kind` = 'DRONE'
WHERE `source_application_id` IS NULL
  AND JSON_CONTAINS(COALESCE(`equipment_capabilities`, JSON_ARRAY()), '"DRONE"')
  AND NOT JSON_CONTAINS(COALESCE(`equipment_capabilities`, JSON_ARRAY()), '"COMBINE"');
--> statement-breakpoint

UPDATE `business_profiles`
SET `kind` = 'COMBINE'
WHERE `source_application_id` IS NULL
  AND JSON_CONTAINS(COALESCE(`equipment_capabilities`, JSON_ARRAY()), '"COMBINE"')
  AND NOT JSON_CONTAINS(COALESCE(`equipment_capabilities`, JSON_ARRAY()), '"DRONE"');
--> statement-breakpoint

CREATE INDEX `ix_business_profiles_kind_status` ON `business_profiles` (`kind`,`status`,`deleted_at`);
--> statement-breakpoint

CREATE TABLE `business_supplier_profiles` (
	`business_id` bigint unsigned NOT NULL,
	`capacity_notes` text,
	`coverage_notes` text,
	`interest_tags` json NOT NULL DEFAULT ('[]'),
	`offered_services` json NOT NULL DEFAULT ('[]'),
	`years_of_experience` int unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_supplier_profiles_business_id` PRIMARY KEY(`business_id`),
	CONSTRAINT `fk_bsp_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade
);
--> statement-breakpoint

CREATE TABLE `business_drone_profiles` (
	`business_id` bigint unsigned NOT NULL,
	`licenses_notes` text,
	`insurance_notes` text,
	`offered_services` json NOT NULL DEFAULT ('[]'),
	`years_of_experience` int unsigned,
	`default_service_radius_km` decimal(8,2),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_drone_profiles_business_id` PRIMARY KEY(`business_id`),
	CONSTRAINT `fk_bdp_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade
);
--> statement-breakpoint

CREATE TABLE `business_combine_profiles` (
	`business_id` bigint unsigned NOT NULL,
	`licenses_notes` text,
	`insurance_notes` text,
	`offered_services` json NOT NULL DEFAULT ('[]'),
	`years_of_experience` int unsigned,
	`default_service_radius_km` decimal(8,2),
	`supported_crops` json NOT NULL DEFAULT ('[]'),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_combine_profiles_business_id` PRIMARY KEY(`business_id`),
	CONSTRAINT `fk_bcp_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade
);
--> statement-breakpoint

INSERT INTO `business_supplier_profiles` (
	`business_id`, `capacity_notes`, `coverage_notes`, `interest_tags`, `offered_services`, `years_of_experience`
)
SELECT
	bp.id,
	bp.capacity_notes,
	bp.coverage_notes,
	COALESCE(sa.interest_tags, JSON_ARRAY()),
	COALESCE(bp.offered_services, JSON_ARRAY()),
	bp.years_of_experience
FROM `business_profiles` bp
LEFT JOIN `supplier_applications` sa ON sa.id = bp.source_application_id
WHERE bp.kind = 'SUPPLIER';
--> statement-breakpoint

INSERT INTO `business_drone_profiles` (
	`business_id`, `licenses_notes`, `insurance_notes`, `offered_services`, `years_of_experience`, `default_service_radius_km`
)
SELECT
	bp.id,
	bp.licenses_notes,
	bp.insurance_notes,
	COALESCE(bp.offered_services, JSON_ARRAY()),
	bp.years_of_experience,
	bp.service_radius_km
FROM `business_profiles` bp
WHERE bp.kind = 'DRONE';
--> statement-breakpoint

INSERT INTO `business_combine_profiles` (
	`business_id`, `licenses_notes`, `insurance_notes`, `offered_services`, `years_of_experience`, `default_service_radius_km`, `supported_crops`
)
SELECT
	bp.id,
	bp.licenses_notes,
	bp.insurance_notes,
	COALESCE(bp.offered_services, JSON_ARRAY()),
	bp.years_of_experience,
	bp.service_radius_km,
	JSON_ARRAY()
FROM `business_profiles` bp
WHERE bp.kind = 'COMBINE';
--> statement-breakpoint

INSERT INTO `business_types` (`slug`, `name`, `description`, `is_active`, `sort_order`)
SELECT 'drone', 'خدمات پهپاد', 'ارائه‌دهندگان خدمات پهپاد کشاورزی', true, 2
WHERE NOT EXISTS (SELECT 1 FROM `business_types` WHERE `slug` = 'drone');
--> statement-breakpoint

INSERT INTO `business_types` (`slug`, `name`, `description`, `is_active`, `sort_order`)
SELECT 'combine', 'خدمات کمباین', 'ارائه‌دهندگان خدمات کمباین و برداشت', true, 3
WHERE NOT EXISTS (SELECT 1 FROM `business_types` WHERE `slug` = 'combine');
--> statement-breakpoint

INSERT INTO `business_types` (`slug`, `name`, `description`, `is_active`, `sort_order`)
SELECT 'supplier', 'تأمین‌کننده محصول', 'فروش و تأمین محصولات کشاورزی', true, 1
WHERE NOT EXISTS (SELECT 1 FROM `business_types` WHERE `slug` = 'supplier');
--> statement-breakpoint

-- Re-link type membership to the correct slug for each kind
DELETE btm FROM `business_type_members` btm
INNER JOIN `business_profiles` bp ON bp.id = btm.business_id;
--> statement-breakpoint

INSERT INTO `business_type_members` (`business_id`, `type_id`)
SELECT bp.id, bt.id
FROM `business_profiles` bp
INNER JOIN `business_types` bt ON bt.slug = CASE bp.kind
	WHEN 'DRONE' THEN 'drone'
	WHEN 'COMBINE' THEN 'combine'
	ELSE 'supplier'
END;
