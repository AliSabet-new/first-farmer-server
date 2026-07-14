ALTER TABLE `classified_listings` ADD `is_negotiable` boolean NOT NULL DEFAULT false;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD `is_negotiable` boolean NOT NULL DEFAULT false;--> statement-breakpoint
UPDATE `classified_listings` SET `is_negotiable` = true WHERE `price` IS NULL OR `price` = 0;--> statement-breakpoint
UPDATE `owner_product_registrations` SET `is_negotiable` = true WHERE `price` IS NULL OR `price` = 0;
