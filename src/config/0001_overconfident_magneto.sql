CREATE TABLE `order_items` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`order_id` bigint unsigned NOT NULL,
	`product_id` bigint unsigned NOT NULL,
	`quantity` int unsigned NOT NULL DEFAULT 1,
	`unit_price` decimal(12,2) NOT NULL DEFAULT '0',
	`total_price` decimal(14,2) NOT NULL DEFAULT '0',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `order_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`buyer_user_id` bigint unsigned NOT NULL,
	`vendor_id` bigint unsigned NOT NULL,
	`city_id` int unsigned,
	`status` enum('PENDING','CONFIRMED','PROCESSING','SHIPPED','DELIVERED','CANCELLED') NOT NULL DEFAULT 'PENDING',
	`payment_status` enum('UNPAID','PAID','FAILED','REFUNDED') NOT NULL DEFAULT 'UNPAID',
	`subtotal_amount` decimal(14,2) NOT NULL DEFAULT '0',
	`discount_amount` decimal(14,2) NOT NULL DEFAULT '0',
	`shipping_amount` decimal(14,2) NOT NULL DEFAULT '0',
	`total_amount` decimal(14,2) NOT NULL DEFAULT '0',
	`tracking_code` varchar(100),
	`payment_ref_code` varchar(100),
	`paid_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `orders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `product_media` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`product_id` bigint unsigned NOT NULL,
	`file_path` varchar(512) NOT NULL,
	`media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
	`sort_order` int NOT NULL DEFAULT 0,
	`is_primary` boolean NOT NULL DEFAULT false,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `product_media_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`vendor_id` bigint unsigned NOT NULL,
	`category_id` int unsigned,
	`parent_id` bigint unsigned,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`sku` varchar(100),
	`type` enum('SIMPLE','VARIANT','BUNDLE') NOT NULL DEFAULT 'SIMPLE',
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
	`description` text,
	`price` decimal(12,2) NOT NULL DEFAULT '0',
	`stock_quantity` int NOT NULL DEFAULT 0,
	`is_infinite_stock` boolean NOT NULL DEFAULT false,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `products_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_products_slug` UNIQUE(`slug`),
	CONSTRAINT `uk_products_vendor_sku` UNIQUE(`vendor_id`,`sku`)
);
--> statement-breakpoint
CREATE TABLE `vendor_media` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`vendor_id` bigint unsigned NOT NULL,
	`file_path` varchar(512) NOT NULL,
	`media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
	`sort_order` int NOT NULL DEFAULT 0,
	`is_primary` boolean NOT NULL DEFAULT false,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `vendor_media_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `vendors` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` text,
	`city_id` int unsigned,
	`address` varchar(500),
	`is_verified` boolean NOT NULL DEFAULT false,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `vendors_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_vendors_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `wallet_transactions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`wallet_id` bigint unsigned NOT NULL,
	`order_id` bigint unsigned,
	`type` enum('DEPOSIT','WITHDRAW','PURCHASE','REFUND','ADJUSTMENT') NOT NULL,
	`status` enum('PENDING','COMPLETED','FAILED','CANCELLED') NOT NULL DEFAULT 'PENDING',
	`amount` decimal(14,2) NOT NULL,
	`balance_after` decimal(14,2),
	`reference_code` varchar(100),
	`description` text,
	`processed_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `wallet_transactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `wallets` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`balance` decimal(14,2) NOT NULL DEFAULT '0',
	`currency_code` char(3) NOT NULL DEFAULT 'IRR',
	`is_locked` boolean NOT NULL DEFAULT false,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `wallets_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_wallets_user_id` UNIQUE(`user_id`)
);
--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_buyer_user_id_users_id_fk` FOREIGN KEY (`buyer_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `product_media` ADD CONSTRAINT `product_media_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `vendor_media` ADD CONSTRAINT `vendor_media_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `wallet_transactions` ADD CONSTRAINT `wallet_transactions_wallet_id_wallets_id_fk` FOREIGN KEY (`wallet_id`) REFERENCES `wallets`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `wallet_transactions` ADD CONSTRAINT `wallet_transactions_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `wallets` ADD CONSTRAINT `wallets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_order_items_order_id` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `ix_order_items_product_id` ON `order_items` (`product_id`);--> statement-breakpoint
CREATE INDEX `ix_orders_buyer_id` ON `orders` (`buyer_user_id`);--> statement-breakpoint
CREATE INDEX `ix_orders_vendor_id` ON `orders` (`vendor_id`);--> statement-breakpoint
CREATE INDEX `ix_orders_status` ON `orders` (`status`,`payment_status`);--> statement-breakpoint
CREATE INDEX `ix_orders_created_at` ON `orders` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_product_media_product_sort` ON `product_media` (`product_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_products_vendor_id` ON `products` (`vendor_id`);--> statement-breakpoint
CREATE INDEX `ix_products_category_id` ON `products` (`category_id`);--> statement-breakpoint
CREATE INDEX `ix_products_status` ON `products` (`status`);--> statement-breakpoint
CREATE INDEX `ix_vendor_media_vendor_sort` ON `vendor_media` (`vendor_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_vendors_user_id` ON `vendors` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_vendors_city_id` ON `vendors` (`city_id`);--> statement-breakpoint
CREATE INDEX `ix_wallet_transactions_wallet_id` ON `wallet_transactions` (`wallet_id`);--> statement-breakpoint
CREATE INDEX `ix_wallet_transactions_order_id` ON `wallet_transactions` (`order_id`);--> statement-breakpoint
CREATE INDEX `ix_wallet_transactions_type_status` ON `wallet_transactions` (`type`,`status`);--> statement-breakpoint
CREATE INDEX `ix_wallet_transactions_created_at` ON `wallet_transactions` (`created_at`);