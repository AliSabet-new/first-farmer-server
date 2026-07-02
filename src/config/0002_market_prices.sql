ALTER TABLE `categories` MODIFY `domain` enum('CLASSIFIED','ARTICLE','FEED','EQUIPMENT','MARKET_PRICE','CORE') NOT NULL DEFAULT 'CORE';--> statement-breakpoint
ALTER TABLE `search_events` MODIFY `resource` enum('listings','classified','equipment','feed','articles','market_prices') NOT NULL;--> statement-breakpoint
CREATE TABLE `market_hubs` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(150) NOT NULL,
	`slug` varchar(150) NOT NULL,
	`province_id` int unsigned,
	`city_id` int unsigned,
	`publish_deadline` timestamp(3),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `market_hubs_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_market_hubs_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `price_commodities` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`parent_id` int unsigned,
	`category_id` int unsigned,
	`name` varchar(150) NOT NULL,
	`slug` varchar(150) NOT NULL,
	`icon` varchar(500),
	`unit` enum('KG','TON','UNIT','BOX','BUNCH') NOT NULL DEFAULT 'KG',
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `price_commodities_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_price_commodities_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `price_commodity_variants` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`commodity_id` int unsigned NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`quality_grade` varchar(50),
	`packaging_type` varchar(50),
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `price_commodity_variants_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_price_commodity_variants_slug` UNIQUE(`commodity_id`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `market_hub_tracked_items` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`hub_id` int unsigned NOT NULL,
	`commodity_id` int unsigned NOT NULL,
	`variant_id` int unsigned,
	`display_order` int NOT NULL DEFAULT 0,
	`is_featured` boolean NOT NULL DEFAULT false,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `market_hub_tracked_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_market_hub_tracked_items` UNIQUE(`hub_id`,`commodity_id`,`variant_id`)
);
--> statement-breakpoint
CREATE TABLE `market_price_snapshots` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`hub_id` int unsigned NOT NULL,
	`commodity_id` int unsigned NOT NULL,
	`variant_id` int unsigned,
	`min_price` decimal(15,2) NOT NULL,
	`max_price` decimal(15,2) NOT NULL,
	`reference_price` decimal(15,2),
	`currency_code` char(3) NOT NULL DEFAULT 'IRR',
	`effective_date` date NOT NULL,
	`source` enum('MANUAL','IMPORT','SYSTEM') NOT NULL DEFAULT 'MANUAL',
	`note` text,
	`created_by_user_id` bigint unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `market_price_snapshots_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_market_price_snapshots_scope_date` UNIQUE(`hub_id`,`commodity_id`,`variant_id`,`effective_date`)
);
--> statement-breakpoint
ALTER TABLE `market_hubs` ADD CONSTRAINT `market_hubs_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hubs` ADD CONSTRAINT `market_hubs_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `price_commodities` ADD CONSTRAINT `price_commodities_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `price_commodity_variants` ADD CONSTRAINT `price_commodity_variants_commodity_id_price_commodities_id_fk` FOREIGN KEY (`commodity_id`) REFERENCES `price_commodities`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hub_tracked_items` ADD CONSTRAINT `market_hub_tracked_items_hub_id_market_hubs_id_fk` FOREIGN KEY (`hub_id`) REFERENCES `market_hubs`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hub_tracked_items` ADD CONSTRAINT `market_hub_tracked_items_commodity_id_price_commodities_id_fk` FOREIGN KEY (`commodity_id`) REFERENCES `price_commodities`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hub_tracked_items` ADD CONSTRAINT `market_hub_tracked_items_variant_id_price_commodity_variants_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `price_commodity_variants`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_price_snapshots` ADD CONSTRAINT `market_price_snapshots_hub_id_market_hubs_id_fk` FOREIGN KEY (`hub_id`) REFERENCES `market_hubs`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_price_snapshots` ADD CONSTRAINT `market_price_snapshots_commodity_id_price_commodities_id_fk` FOREIGN KEY (`commodity_id`) REFERENCES `price_commodities`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_price_snapshots` ADD CONSTRAINT `market_price_snapshots_variant_id_price_commodity_variants_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `price_commodity_variants`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_price_snapshots` ADD CONSTRAINT `market_price_snapshots_created_by_user_id_users_id_fk` FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_market_hubs_province_id` ON `market_hubs` (`province_id`);--> statement-breakpoint
CREATE INDEX `ix_market_hubs_city_id` ON `market_hubs` (`city_id`);--> statement-breakpoint
CREATE INDEX `ix_price_commodities_parent_id` ON `price_commodities` (`parent_id`);--> statement-breakpoint
CREATE INDEX `ix_price_commodities_category_id` ON `price_commodities` (`category_id`);--> statement-breakpoint
CREATE INDEX `ix_price_commodity_variants_commodity_id` ON `price_commodity_variants` (`commodity_id`);--> statement-breakpoint
CREATE INDEX `ix_market_hub_tracked_items_hub_order` ON `market_hub_tracked_items` (`hub_id`,`display_order`);--> statement-breakpoint
CREATE INDEX `ix_market_price_snapshots_hub_date` ON `market_price_snapshots` (`hub_id`,`effective_date`);--> statement-breakpoint
CREATE INDEX `ix_market_price_snapshots_commodity_date` ON `market_price_snapshots` (`commodity_id`,`effective_date`);--> statement-breakpoint
CREATE INDEX `ix_market_price_snapshots_created_at` ON `market_price_snapshots` (`created_at`);
