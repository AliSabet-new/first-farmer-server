ALTER TABLE `owner_product_registrations`
  ADD COLUMN `promotion_style_badge` ENUM('TODAY_SPECIAL','EXPORT','FEATURED') NULL AFTER `promotion_discount_percent`;
--> statement-breakpoint
ALTER TABLE `classified_listings`
  ADD COLUMN `promotion_style_badge` ENUM('TODAY_SPECIAL','EXPORT','FEATURED') NULL AFTER `promotion_discount_percent`;
