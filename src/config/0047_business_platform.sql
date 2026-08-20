CREATE TABLE IF NOT EXISTS `business_profiles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `owner_user_id` bigint unsigned NOT NULL,
  `name` varchar(200) NOT NULL,
  `slug` varchar(220) NOT NULL,
  `description` text,
  `logo_path` varchar(512),
  `cover_path` varchar(512),
  `gallery_paths` json NOT NULL,
  `contact_phone` varchar(20),
  `whatsapp_phone` varchar(20),
  `website_url` varchar(512),
  `instagram_url` varchar(512),
  `telegram_url` varchar(512),
  `province_id` int unsigned,
  `city_id` int unsigned,
  `latitude` decimal(10,7),
  `longitude` decimal(10,7),
  `address` varchar(500),
  `status` enum('ACTIVE','INACTIVE','SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  `published_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_business_profiles_slug` (`slug`),
  UNIQUE KEY `uk_business_profiles_active_owner` (`owner_user_id`),
  KEY `ix_business_profiles_owner` (`owner_user_id`,`deleted_at`),
  KEY `ix_business_profiles_status` (`status`,`deleted_at`),
  KEY `ix_business_profiles_city` (`city_id`)
);
--> statement-breakpoint

ALTER TABLE `business_profiles`
  ADD CONSTRAINT `fk_bp_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
--> statement-breakpoint

ALTER TABLE `business_profiles`
  ADD CONSTRAINT `fk_bp_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
--> statement-breakpoint

ALTER TABLE `business_profiles`
  ADD CONSTRAINT `fk_bp_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `business_applications` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `kind` enum('PRODUCT','INPUTS') NOT NULL,
  `status` enum('DRAFT','PENDING','APPROVED','REJECTED','CHANGES_REQUESTED') NOT NULL DEFAULT 'DRAFT',
  `display_name` varchar(200) NOT NULL,
  `description` text,
  `contact_phone` varchar(20) NOT NULL,
  `whatsapp_phone` varchar(20),
  `website_url` varchar(512),
  `instagram_url` varchar(512),
  `telegram_url` varchar(512),
  `province_id` int unsigned,
  `city_id` int unsigned,
  `latitude` decimal(10,7),
  `longitude` decimal(10,7),
  `address` varchar(500),
  `logo_path` varchar(512),
  `cover_path` varchar(512),
  `gallery_paths` json NOT NULL,
  `video_public_id` char(36),
  `kind_payload` json NOT NULL,
  `terms_accepted_at` timestamp(3) NULL,
  `reject_reason` text,
  `reviewed_by` bigint unsigned,
  `reviewed_at` timestamp(3) NULL,
  `business_id` bigint unsigned,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_business_apps_user_kind_status` (`user_id`,`kind`,`status`),
  KEY `ix_business_apps_kind_status` (`kind`,`status`,`created_at`),
  KEY `ix_business_apps_business` (`business_id`),
  CONSTRAINT `fk_ba_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ba_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ba_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ba_reviewed_by` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_ba_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `product_business_profiles` (
  `business_id` bigint unsigned NOT NULL,
  `status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `roles` json NOT NULL,
  `activity_categories` json NOT NULL,
  `coverage_province_ids` json NOT NULL,
  `coverage_nationwide` tinyint(1) NOT NULL DEFAULT 0,
  `coverage_export` tinyint(1) NOT NULL DEFAULT 0,
  `coverage_notes` text,
  `capacity_amount` decimal(15,2),
  `capacity_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `capacity_period` enum('DAY','WEEK','MONTH','YEAR'),
  `years_of_experience` int unsigned,
  `interest_tags` json NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`business_id`),
  CONSTRAINT `pk_product_business_profiles` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `inputs_business_profiles` (
  `business_id` bigint unsigned NOT NULL,
  `status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `roles` json NOT NULL,
  `activity_categories` json NOT NULL,
  `coverage_province_ids` json NOT NULL,
  `coverage_nationwide` tinyint(1) NOT NULL DEFAULT 0,
  `coverage_export` tinyint(1) NOT NULL DEFAULT 0,
  `coverage_notes` text,
  `capacity_amount` decimal(15,2),
  `capacity_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `capacity_period` enum('DAY','WEEK','MONTH','YEAR'),
  `years_of_experience` int unsigned,
  `interest_tags` json NOT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`business_id`),
  CONSTRAINT `pk_inputs_business_profiles` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `product_supplier_listings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `business_id` bigint unsigned NOT NULL,
  `category_id` int unsigned,
  `title` varchar(255) NOT NULL,
  `description` text,
  `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NOT NULL DEFAULT 'TON',
  `base_price` decimal(18,2),
  `price_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `min_order_qty` decimal(15,2),
  `min_order_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `capacity_notes` text,
  `capacity_amount` decimal(15,2),
  `capacity_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `capacity_period` enum('DAY','WEEK','MONTH','YEAR'),
  `seasonality_notes` text,
  `packaging_notes` text,
  `status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `published_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_product_listings_business` (`business_id`,`status`,`deleted_at`),
  KEY `ix_product_listings_category` (`category_id`,`status`,`deleted_at`),
  KEY `ix_product_listings_published` (`status`,`published_at`),
  CONSTRAINT `fk_product_listings_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_product_listings_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `product_supplier_listing_media` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `listing_id` bigint unsigned NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_pslm_listing_sort` (`listing_id`,`sort_order`),
  CONSTRAINT `fk_pslm_listing` FOREIGN KEY (`listing_id`) REFERENCES `product_supplier_listings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `inputs_supplier_listings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `business_id` bigint unsigned NOT NULL,
  `category_id` int unsigned,
  `title` varchar(255) NOT NULL,
  `description` text,
  `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NOT NULL DEFAULT 'TON',
  `base_price` decimal(18,2),
  `price_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `min_order_qty` decimal(15,2),
  `min_order_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `capacity_notes` text,
  `capacity_amount` decimal(15,2),
  `capacity_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `capacity_period` enum('DAY','WEEK','MONTH','YEAR'),
  `seasonality_notes` text,
  `packaging_notes` text,
  `status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  `published_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_inputs_listings_business` (`business_id`,`status`,`deleted_at`),
  KEY `ix_inputs_listings_category` (`category_id`,`status`,`deleted_at`),
  KEY `ix_inputs_listings_published` (`status`,`published_at`),
  CONSTRAINT `fk_inputs_listings_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_inputs_listings_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `inputs_supplier_listing_media` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `listing_id` bigint unsigned NOT NULL,
  `file_path` varchar(512) NOT NULL,
  `media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_islm_listing_sort` (`listing_id`,`sort_order`),
  CONSTRAINT `fk_islm_listing` FOREIGN KEY (`listing_id`) REFERENCES `inputs_supplier_listings` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `product_supply_requests` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `requester_user_id` bigint unsigned NOT NULL,
  `visibility` enum('OPEN','DIRECT') NOT NULL DEFAULT 'OPEN',
  `request_kind` enum('RFP','PRICE_INQUIRY') NOT NULL DEFAULT 'RFP',
  `target_business_id` bigint unsigned,
  `listing_id` bigint unsigned,
  `title` varchar(255) NOT NULL,
  `product_type` varchar(255),
  `description` text,
  `reference_image_path` varchar(512),
  `quantity` decimal(15,2),
  `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `province_id` int unsigned,
  `city_id` int unsigned,
  `delivery_mode` enum('FLEXIBLE','URGENT','WITHIN_WEEK','WITHIN_MONTH','EXACT_DATE') NOT NULL DEFAULT 'FLEXIBLE',
  `price_preference` enum('HAS_PRICE','NEGOTIABLE','AWAITING_SUPPLIER') NOT NULL DEFAULT 'AWAITING_SUPPLIER',
  `budget_price` decimal(18,2),
  `deadline_at` timestamp(3) NULL,
  `expires_at` timestamp(3) NULL,
  `status` enum('PENDING_ADMIN','OPEN','ORDERED','CLOSED','CANCELLED','EXPIRED') NOT NULL DEFAULT 'PENDING_ADMIN',
  `approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
  `accepted_bid_id` bigint unsigned,
  `requester_unread` tinyint(1) NOT NULL DEFAULT 0,
  `owner_unread` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_psr_requester` (`requester_user_id`,`status`),
  KEY `ix_psr_target` (`target_business_id`,`status`),
  KEY `ix_psr_listing` (`listing_id`),
  KEY `ix_psr_admin` (`approval_status`,`status`,`created_at`),
  KEY `ix_psr_deadline` (`status`,`deadline_at`),
  CONSTRAINT `fk_psr_requester` FOREIGN KEY (`requester_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_psr_target` FOREIGN KEY (`target_business_id`) REFERENCES `business_profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_psr_listing` FOREIGN KEY (`listing_id`) REFERENCES `product_supplier_listings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_psr_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_psr_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `product_supply_bids` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `business_id` bigint unsigned NOT NULL,
  `price` decimal(18,2) NOT NULL,
  `message` text,
  `available_qty` decimal(15,2),
  `delivery_days` int unsigned,
  `listing_id` bigint unsigned,
  `status` enum('PENDING','ACCEPTED','REJECTED','WITHDRAWN') NOT NULL DEFAULT 'PENDING',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_psb_request_business` (`request_id`,`business_id`),
  KEY `ix_psb_business` (`business_id`,`status`),
  CONSTRAINT `fk_psb_request` FOREIGN KEY (`request_id`) REFERENCES `product_supply_requests` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_psb_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_psb_listing` FOREIGN KEY (`listing_id`) REFERENCES `product_supplier_listings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `product_supply_orders` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `bid_id` bigint unsigned NOT NULL,
  `business_id` bigint unsigned NOT NULL,
  `requester_user_id` bigint unsigned NOT NULL,
  `agreed_price` decimal(18,2) NOT NULL,
  `quantity` decimal(15,2),
  `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `status` enum('ACCEPTED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'ACCEPTED',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_pso_request` (`request_id`),
  UNIQUE KEY `uk_pso_bid` (`bid_id`),
  KEY `ix_pso_business` (`business_id`,`status`),
  CONSTRAINT `fk_pso_request` FOREIGN KEY (`request_id`) REFERENCES `product_supply_requests` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_pso_bid` FOREIGN KEY (`bid_id`) REFERENCES `product_supply_bids` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_pso_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_pso_requester` FOREIGN KEY (`requester_user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `inputs_supply_requests` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `requester_user_id` bigint unsigned NOT NULL,
  `visibility` enum('OPEN','DIRECT') NOT NULL DEFAULT 'OPEN',
  `request_kind` enum('RFP','PRICE_INQUIRY') NOT NULL DEFAULT 'RFP',
  `target_business_id` bigint unsigned,
  `listing_id` bigint unsigned,
  `title` varchar(255) NOT NULL,
  `product_type` varchar(255),
  `description` text,
  `reference_image_path` varchar(512),
  `quantity` decimal(15,2),
  `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `province_id` int unsigned,
  `city_id` int unsigned,
  `delivery_mode` enum('FLEXIBLE','URGENT','WITHIN_WEEK','WITHIN_MONTH','EXACT_DATE') NOT NULL DEFAULT 'FLEXIBLE',
  `price_preference` enum('HAS_PRICE','NEGOTIABLE','AWAITING_SUPPLIER') NOT NULL DEFAULT 'AWAITING_SUPPLIER',
  `budget_price` decimal(18,2),
  `deadline_at` timestamp(3) NULL,
  `expires_at` timestamp(3) NULL,
  `status` enum('PENDING_ADMIN','OPEN','ORDERED','CLOSED','CANCELLED','EXPIRED') NOT NULL DEFAULT 'PENDING_ADMIN',
  `approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
  `accepted_bid_id` bigint unsigned,
  `requester_unread` tinyint(1) NOT NULL DEFAULT 0,
  `owner_unread` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_isr_requester` (`requester_user_id`,`status`),
  KEY `ix_isr_target` (`target_business_id`,`status`),
  KEY `ix_isr_listing` (`listing_id`),
  KEY `ix_isr_admin` (`approval_status`,`status`,`created_at`),
  KEY `ix_isr_deadline` (`status`,`deadline_at`),
  CONSTRAINT `fk_isr_requester` FOREIGN KEY (`requester_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_isr_target` FOREIGN KEY (`target_business_id`) REFERENCES `business_profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_isr_listing` FOREIGN KEY (`listing_id`) REFERENCES `inputs_supplier_listings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_isr_province` FOREIGN KEY (`province_id`) REFERENCES `provinces` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_isr_city` FOREIGN KEY (`city_id`) REFERENCES `cities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `inputs_supply_bids` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `business_id` bigint unsigned NOT NULL,
  `price` decimal(18,2) NOT NULL,
  `message` text,
  `available_qty` decimal(15,2),
  `delivery_days` int unsigned,
  `listing_id` bigint unsigned,
  `status` enum('PENDING','ACCEPTED','REJECTED','WITHDRAWN') NOT NULL DEFAULT 'PENDING',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_isb_request_business` (`request_id`,`business_id`),
  KEY `ix_isb_business` (`business_id`,`status`),
  CONSTRAINT `fk_isb_request` FOREIGN KEY (`request_id`) REFERENCES `inputs_supply_requests` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_isb_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_isb_listing` FOREIGN KEY (`listing_id`) REFERENCES `inputs_supplier_listings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `inputs_supply_orders` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint unsigned NOT NULL,
  `bid_id` bigint unsigned NOT NULL,
  `business_id` bigint unsigned NOT NULL,
  `requester_user_id` bigint unsigned NOT NULL,
  `agreed_price` decimal(18,2) NOT NULL,
  `quantity` decimal(15,2),
  `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
  `status` enum('ACCEPTED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'ACCEPTED',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_iso_request` (`request_id`),
  UNIQUE KEY `uk_iso_bid` (`bid_id`),
  KEY `ix_iso_business` (`business_id`,`status`),
  CONSTRAINT `fk_iso_request` FOREIGN KEY (`request_id`) REFERENCES `inputs_supply_requests` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_iso_bid` FOREIGN KEY (`bid_id`) REFERENCES `inputs_supply_bids` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_iso_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_iso_requester` FOREIGN KEY (`requester_user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
);
--> statement-breakpoint

ALTER TABLE `notifications`
  MODIFY `type` enum('ORDER','ORDER_STATUS','PAYMENT','VENDOR_APPROVAL','PRODUCT_APPROVAL','LISTING_APPROVAL','COMMENT_APPROVAL','RATING','SYSTEM','PROMOTION','MESSAGE','BUSINESS_APPLICATION','PRODUCT_SUPPLY_REQUEST','PRODUCT_SUPPLY_BID','PRODUCT_SUPPLY_ORDER','INPUTS_SUPPLY_REQUEST','INPUTS_SUPPLY_BID','INPUTS_SUPPLY_ORDER') NOT NULL,
  ALGORITHM=INSTANT;
--> statement-breakpoint

ALTER TABLE `conversations`
  MODIFY `context_type` enum('NONE','CLASSIFIED','OWNER_PRODUCT','PRODUCT_SUPPLY','INPUTS_SUPPLY') NOT NULL DEFAULT 'NONE',
  ALGORITHM=INSTANT;
--> statement-breakpoint

ALTER TABLE `reports`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','LISTING','FEED_ITEM','ARTICLE','MEDIA_ASSET','REVIEW','MESSAGE','USER','BUSINESS','PRODUCT_SUPPLY_REQUEST','INPUTS_SUPPLY_REQUEST'),
  ALGORITHM=INSTANT;
--> statement-breakpoint

ALTER TABLE `videos`
  MODIFY `entity_type` enum('NONE','CLASSIFIED','OWNER_PRODUCT','BUSINESS') NOT NULL DEFAULT 'NONE',
  ALGORITHM=INSTANT;
--> statement-breakpoint

ALTER TABLE `search_events`
  MODIFY `resource` enum('listings','classified','feed','articles','market_prices','suppliers','inputs') NOT NULL,
  ALGORITHM=INSTANT;
