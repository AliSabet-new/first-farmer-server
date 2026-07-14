CREATE TABLE `business_profiles` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`owner_user_id` bigint unsigned NOT NULL,
	`name` varchar(200) NOT NULL,
	`slug` varchar(220) NOT NULL,
	`description` text,
	`logo_path` varchar(512),
	`contact_phone` varchar(20),
	`province_id` int unsigned,
	`city_id` int unsigned,
	`capacity_notes` text,
	`coverage_notes` text,
	`status` enum('ACTIVE','INACTIVE','SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
	`source_application_id` bigint unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `business_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_business_profiles_owner` UNIQUE(`owner_user_id`),
	CONSTRAINT `uk_business_profiles_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `business_type_members` (
	`business_id` bigint unsigned NOT NULL,
	`type_id` int unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_business_type_members` PRIMARY KEY(`business_id`,`type_id`)
);
--> statement-breakpoint
CREATE TABLE `business_types` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`slug` varchar(64) NOT NULL,
	`name` varchar(100) NOT NULL,
	`description` text,
	`is_active` boolean NOT NULL DEFAULT true,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_types_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_business_types_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `catalog_products` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`slug` varchar(100) NOT NULL,
	`name` varchar(150) NOT NULL,
	`description` text,
	`default_unit` enum('KG','TON','UNIT','BOX','BUNCH') NOT NULL DEFAULT 'TON',
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `catalog_products_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_catalog_products_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `marketplace_orders` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`request_id` bigint unsigned NOT NULL,
	`proposal_id` bigint unsigned NOT NULL,
	`business_id` bigint unsigned NOT NULL,
	`requester_user_id` bigint unsigned NOT NULL,
	`agreed_price` decimal(15,2) NOT NULL,
	`quantity` decimal(15,2),
	`unit` enum('KG','TON','UNIT','BOX','BUNCH'),
	`status` enum('PENDING','CONFIRMED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `marketplace_orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_mkt_orders_request` UNIQUE(`request_id`),
	CONSTRAINT `uk_mkt_orders_proposal` UNIQUE(`proposal_id`)
);
--> statement-breakpoint
CREATE TABLE `marketplace_proposals` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`request_id` bigint unsigned NOT NULL,
	`business_id` bigint unsigned NOT NULL,
	`price` decimal(15,2) NOT NULL,
	`message` text,
	`delivery_days` int unsigned,
	`available_qty` decimal(15,2),
	`status` enum('PENDING','ACCEPTED','REJECTED','WITHDRAWN') NOT NULL DEFAULT 'PENDING',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `marketplace_proposals_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_mkt_prop_request_biz` UNIQUE(`request_id`,`business_id`)
);
--> statement-breakpoint
CREATE TABLE `marketplace_requests` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`requester_user_id` bigint unsigned NOT NULL,
	`kind` enum('PRODUCT') NOT NULL DEFAULT 'PRODUCT',
	`visibility` enum('OPEN_BID','DIRECT') NOT NULL DEFAULT 'OPEN_BID',
	`target_business_id` bigint unsigned,
	`catalog_product_id` int unsigned,
	`title` varchar(255) NOT NULL,
	`description` text,
	`quantity` decimal(15,2),
	`unit` enum('KG','TON','UNIT','BOX','BUNCH') DEFAULT 'TON',
	`province_id` int unsigned,
	`city_id` int unsigned,
	`deadline_at` timestamp(3),
	`status` enum('OPEN','CLOSED','CANCELLED','FULFILLED') NOT NULL DEFAULT 'OPEN',
	`accepted_proposal_id` bigint unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `marketplace_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `product_offers` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`business_id` bigint unsigned NOT NULL,
	`catalog_product_id` int unsigned NOT NULL,
	`title` varchar(255),
	`description` text,
	`price` decimal(15,2) NOT NULL,
	`unit` enum('KG','TON','UNIT','BOX','BUNCH') NOT NULL DEFAULT 'TON',
	`quantity_available` decimal(15,2),
	`min_order_qty` decimal(15,2),
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `product_offers_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_product_offers_biz_catalog` UNIQUE(`business_id`,`catalog_product_id`)
);
--> statement-breakpoint
CREATE TABLE `supplier_applications` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`status` enum('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
	`display_name` varchar(200) NOT NULL,
	`description` text,
	`contact_phone` varchar(20) NOT NULL,
	`province_id` int unsigned,
	`city_id` int unsigned,
	`capacity_notes` text,
	`coverage_notes` text,
	`interest_tags` json DEFAULT ('[]'),
	`documents` json NOT NULL DEFAULT ('[]'),
	`reject_reason` text,
	`reviewed_by` bigint unsigned,
	`reviewed_at` timestamp(3),
	`business_profile_id` bigint unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `supplier_applications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `entity_metrics` MODIFY COLUMN `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','SERVICE_REQUEST','MARKET_HUB','BUSINESS','PRODUCT_OFFER','MARKETPLACE_REQUEST') NOT NULL;--> statement-breakpoint
ALTER TABLE `notifications` MODIFY COLUMN `type` enum('ORDER','ORDER_STATUS','PAYMENT','VENDOR_APPROVAL','PRODUCT_APPROVAL','LISTING_APPROVAL','COMMENT_APPROVAL','RATING','SYSTEM','PROMOTION','MESSAGE','BUSINESS_APPROVAL','MARKETPLACE_REQUEST','MARKETPLACE_PROPOSAL') NOT NULL;--> statement-breakpoint
ALTER TABLE `search_events` MODIFY COLUMN `resource` enum('listings','classified','equipment','feed','articles','market_prices','suppliers') NOT NULL;--> statement-breakpoint
ALTER TABLE `track_events` MODIFY COLUMN `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','SERVICE_REQUEST','MARKET_HUB','BUSINESS','PRODUCT_OFFER','MARKETPLACE_REQUEST') NOT NULL;--> statement-breakpoint
ALTER TABLE `user_saved_items` MODIFY COLUMN `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','SERVICE_REQUEST','FEED_ITEM','ARTICLE','BUSINESS','PRODUCT_OFFER','MARKETPLACE_REQUEST') NOT NULL;--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `role` enum('SUPER_ADMIN','ADMIN','SELLER','CUSTOMER','VERIFIED_CUSTOMER','SERVICE_PROVIDER') NOT NULL DEFAULT 'CUSTOMER';--> statement-breakpoint
ALTER TABLE `business_profiles` ADD CONSTRAINT `business_profiles_owner_user_id_users_id_fk` FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD CONSTRAINT `business_profiles_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD CONSTRAINT `business_profiles_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `business_profiles` ADD CONSTRAINT `fk_bp_source_app` FOREIGN KEY (`source_application_id`) REFERENCES `supplier_applications`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `business_type_members` ADD CONSTRAINT `fk_btm_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `business_type_members` ADD CONSTRAINT `fk_btm_type` FOREIGN KEY (`type_id`) REFERENCES `business_types`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_orders` ADD CONSTRAINT `marketplace_orders_requester_user_id_users_id_fk` FOREIGN KEY (`requester_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_orders` ADD CONSTRAINT `fk_mkt_ord_request` FOREIGN KEY (`request_id`) REFERENCES `marketplace_requests`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_orders` ADD CONSTRAINT `fk_mkt_ord_proposal` FOREIGN KEY (`proposal_id`) REFERENCES `marketplace_proposals`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_orders` ADD CONSTRAINT `fk_mkt_ord_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_proposals` ADD CONSTRAINT `fk_mkt_prop_request` FOREIGN KEY (`request_id`) REFERENCES `marketplace_requests`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_proposals` ADD CONSTRAINT `fk_mkt_prop_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_requests` ADD CONSTRAINT `marketplace_requests_requester_user_id_users_id_fk` FOREIGN KEY (`requester_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_requests` ADD CONSTRAINT `marketplace_requests_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_requests` ADD CONSTRAINT `marketplace_requests_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_requests` ADD CONSTRAINT `fk_mkt_req_target_biz` FOREIGN KEY (`target_business_id`) REFERENCES `business_profiles`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `marketplace_requests` ADD CONSTRAINT `fk_mkt_req_catalog` FOREIGN KEY (`catalog_product_id`) REFERENCES `catalog_products`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `product_offers` ADD CONSTRAINT `fk_po_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `product_offers` ADD CONSTRAINT `fk_po_catalog` FOREIGN KEY (`catalog_product_id`) REFERENCES `catalog_products`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD CONSTRAINT `supplier_applications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD CONSTRAINT `supplier_applications_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD CONSTRAINT `supplier_applications_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `supplier_applications` ADD CONSTRAINT `supplier_applications_reviewed_by_users_id_fk` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_business_profiles_status` ON `business_profiles` (`status`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `ix_business_profiles_city` ON `business_profiles` (`city_id`);--> statement-breakpoint
CREATE INDEX `ix_btm_type_id` ON `business_type_members` (`type_id`);--> statement-breakpoint
CREATE INDEX `ix_business_types_active` ON `business_types` (`is_active`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_catalog_products_active` ON `catalog_products` (`is_active`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_mkt_orders_business` ON `marketplace_orders` (`business_id`,`status`);--> statement-breakpoint
CREATE INDEX `ix_mkt_orders_requester` ON `marketplace_orders` (`requester_user_id`,`status`);--> statement-breakpoint
CREATE INDEX `ix_mkt_prop_business` ON `marketplace_proposals` (`business_id`,`status`);--> statement-breakpoint
CREATE INDEX `ix_mkt_req_requester` ON `marketplace_requests` (`requester_user_id`,`status`);--> statement-breakpoint
CREATE INDEX `ix_mkt_req_visibility_status` ON `marketplace_requests` (`visibility`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_mkt_req_target_biz` ON `marketplace_requests` (`target_business_id`);--> statement-breakpoint
CREATE INDEX `ix_mkt_req_catalog` ON `marketplace_requests` (`catalog_product_id`);--> statement-breakpoint
CREATE INDEX `ix_product_offers_status` ON `product_offers` (`status`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `ix_product_offers_catalog` ON `product_offers` (`catalog_product_id`);--> statement-breakpoint
CREATE INDEX `ix_supplier_apps_user_id` ON `supplier_applications` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_supplier_apps_status` ON `supplier_applications` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_supplier_apps_city` ON `supplier_applications` (`city_id`);