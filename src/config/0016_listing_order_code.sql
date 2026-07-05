ALTER TABLE `owner_product_registrations` ADD `order_code` varchar(12);--> statement-breakpoint
UPDATE `owner_product_registrations` SET `order_code` = CONCAT('3', LPAD(`id`, 7, '0')) WHERE `order_code` IS NULL;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` MODIFY `order_code` varchar(12) NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `uk_opr_order_code` ON `owner_product_registrations` (`order_code`);--> statement-breakpoint
ALTER TABLE `classified_listings` ADD `order_code` varchar(12);--> statement-breakpoint
UPDATE `classified_listings` SET `order_code` = CONCAT('4', LPAD(`id`, 7, '0')) WHERE `order_code` IS NULL;--> statement-breakpoint
ALTER TABLE `classified_listings` MODIFY `order_code` varchar(12) NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `uk_classified_listings_order_code` ON `classified_listings` (`order_code`);
