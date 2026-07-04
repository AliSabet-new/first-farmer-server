ALTER TABLE `classified_listings` ADD `promotion_tier` tinyint unsigned NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `classified_listings` ADD `promotion_until` timestamp(3) NULL;--> statement-breakpoint
ALTER TABLE `classified_listings` ADD `promotion_discount_percent` decimal(5,2) NULL;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD `promotion_tier` tinyint unsigned NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD `promotion_until` timestamp(3) NULL;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD `promotion_discount_percent` decimal(5,2) NULL;--> statement-breakpoint
CREATE INDEX `ix_classified_listings_promotion_feed` ON `classified_listings` (`promotion_tier`, `promotion_until`, `published_at`);--> statement-breakpoint
CREATE INDEX `ix_opr_promotion_feed` ON `owner_product_registrations` (`promotion_tier`, `promotion_until`, `published_at`);
