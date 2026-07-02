ALTER TABLE `provinces` ADD `is_active` boolean NOT NULL DEFAULT true;--> statement-breakpoint
ALTER TABLE `cities` ADD `is_active` boolean NOT NULL DEFAULT true;--> statement-breakpoint
CREATE INDEX `ix_provinces_is_active` ON `provinces` (`is_active`);--> statement-breakpoint
CREATE INDEX `ix_provinces_sort_order` ON `provinces` (`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_cities_is_active` ON `cities` (`is_active`);--> statement-breakpoint
CREATE INDEX `ix_cities_sort_order` ON `cities` (`sort_order`);
