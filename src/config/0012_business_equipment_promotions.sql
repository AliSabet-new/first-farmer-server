ALTER TABLE `business_profiles` ADD `promotion_tier` tinyint unsigned NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `promotion_until` timestamp(3);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `promotion_discount_percent` decimal(5,2);--> statement-breakpoint
ALTER TABLE `business_profiles` ADD `published_at` timestamp(3);--> statement-breakpoint
CREATE INDEX `ix_business_profiles_promotion_feed` ON `business_profiles` (`promotion_tier`,`promotion_until`,`published_at`);--> statement-breakpoint
ALTER TABLE `business_equipment_offerings` ADD `promotion_tier` tinyint unsigned NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `business_equipment_offerings` ADD `promotion_until` timestamp(3);--> statement-breakpoint
ALTER TABLE `business_equipment_offerings` ADD `promotion_discount_percent` decimal(5,2);--> statement-breakpoint
ALTER TABLE `business_equipment_offerings` ADD `published_at` timestamp(3);--> statement-breakpoint
CREATE INDEX `ix_beo_promotion_feed` ON `business_equipment_offerings` (`promotion_tier`,`promotion_until`,`published_at`);
