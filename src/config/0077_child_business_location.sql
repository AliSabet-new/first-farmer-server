-- Per-stack HQ location (PRODUCT / INPUTS / EQUIPMENT). Parent shell location remains as shared fallback.
ALTER TABLE `product_business_profiles`
  ADD COLUMN `province_id` int unsigned NULL AFTER `coverage_notes`,
  ADD COLUMN `city_id` int unsigned NULL AFTER `province_id`,
  ADD COLUMN `latitude` decimal(10,7) NULL AFTER `city_id`,
  ADD COLUMN `longitude` decimal(10,7) NULL AFTER `latitude`,
  ADD COLUMN `address` varchar(500) NULL AFTER `longitude`,
  ADD KEY `ix_product_business_profiles_city` (`city_id`),
  ADD CONSTRAINT `fk_product_bp_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_product_bp_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `inputs_business_profiles`
  ADD COLUMN `province_id` int unsigned NULL AFTER `coverage_notes`,
  ADD COLUMN `city_id` int unsigned NULL AFTER `province_id`,
  ADD COLUMN `latitude` decimal(10,7) NULL AFTER `city_id`,
  ADD COLUMN `longitude` decimal(10,7) NULL AFTER `latitude`,
  ADD COLUMN `address` varchar(500) NULL AFTER `longitude`,
  ADD KEY `ix_inputs_business_profiles_city` (`city_id`),
  ADD CONSTRAINT `fk_inputs_bp_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_inputs_bp_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `equipment_business_profiles`
  ADD COLUMN `province_id` int unsigned NULL AFTER `coverage_notes`,
  ADD COLUMN `city_id` int unsigned NULL AFTER `province_id`,
  ADD COLUMN `latitude` decimal(10,7) NULL AFTER `city_id`,
  ADD COLUMN `longitude` decimal(10,7) NULL AFTER `latitude`,
  ADD COLUMN `address` varchar(500) NULL AFTER `longitude`,
  ADD KEY `ix_equipment_business_profiles_city` (`city_id`),
  ADD CONSTRAINT `fk_equipment_bp_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_equipment_bp_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
UPDATE `product_business_profiles` AS c
INNER JOIN `business_profiles` AS p ON p.id = c.business_id
SET
  c.province_id = p.province_id,
  c.city_id = p.city_id,
  c.latitude = p.latitude,
  c.longitude = p.longitude,
  c.address = p.address;--> statement-breakpoint
UPDATE `inputs_business_profiles` AS c
INNER JOIN `business_profiles` AS p ON p.id = c.business_id
SET
  c.province_id = p.province_id,
  c.city_id = p.city_id,
  c.latitude = p.latitude,
  c.longitude = p.longitude,
  c.address = p.address;--> statement-breakpoint
UPDATE `equipment_business_profiles` AS c
INNER JOIN `business_profiles` AS p ON p.id = c.business_id
SET
  c.province_id = p.province_id,
  c.city_id = p.city_id,
  c.latitude = p.latitude,
  c.longitude = p.longitude,
  c.address = p.address;
