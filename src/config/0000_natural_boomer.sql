CREATE TABLE `anonymous_sessions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`public_id` char(36) NOT NULL,
	`visitor_hash` varchar(64) NOT NULL,
	`user_id` bigint unsigned,
	`platform` enum('web','android','ios','unknown') NOT NULL DEFAULT 'unknown',
	`user_agent` varchar(512),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`last_seen_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `anonymous_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_anonymous_sessions_public_id` UNIQUE(`public_id`)
);
--> statement-breakpoint
CREATE TABLE `article_tags` (
	`article_id` bigint unsigned NOT NULL,
	`tag_id` bigint unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_article_tags` PRIMARY KEY(`article_id`,`tag_id`)
);
--> statement-breakpoint
CREATE TABLE `articles` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`author_user_id` bigint unsigned NOT NULL,
	`kind` enum('NEWS','ARTICLE') NOT NULL DEFAULT 'ARTICLE',
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`excerpt` text,
	`body` text,
	`cover_image_path` varchar(512),
	`status` enum('DRAFT','PUBLISHED','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
	`approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
	`published_at` timestamp(3),
	`view_count` int unsigned NOT NULL DEFAULT 0,
	`blog_priority` tinyint unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `articles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_articles_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`actor_user_id` bigint unsigned,
	`action` varchar(64) NOT NULL,
	`category` enum('AUTH','LISTING','MESSAGE','ADMIN','SYSTEM') NOT NULL DEFAULT 'SYSTEM',
	`entity_type` varchar(32),
	`entity_id` bigint unsigned,
	`metadata` json,
	`ip` varchar(45),
	`user_agent` varchar(512),
	`request_id` varchar(64),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`parent_id` int unsigned,
	`domain` enum('CLASSIFIED','OWNER_PRODUCT','EVENT') NOT NULL DEFAULT 'CLASSIFIED',
	`name` varchar(150) NOT NULL,
	`slug` varchar(150) NOT NULL,
	`icon` varchar(500),
	`sort_order` int NOT NULL DEFAULT 0,
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_categories_domain_slug` UNIQUE(`domain`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `cities` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`province_id` int unsigned NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `cities_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_cities_province_slug` UNIQUE(`province_id`,`slug`)
);
--> statement-breakpoint
CREATE TABLE `classified_listing_media` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`listing_id` bigint unsigned NOT NULL,
	`file_path` varchar(512) NOT NULL,
	`media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `classified_listing_media_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `classified_listings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`province_id` int unsigned,
	`city_id` int unsigned,
	`category_id` int unsigned,
	`title` varchar(255) NOT NULL,
	`description` text,
	`listing_type` enum('SALE','RENTAL','WANTED','SERVICE') NOT NULL DEFAULT 'SALE',
	`price` decimal(15,2),
	`is_fixed_price` boolean NOT NULL DEFAULT true,
	`is_exchangeable` boolean NOT NULL DEFAULT false,
	`discount` decimal(5,2),
	`latitude` decimal(10,7),
	`longitude` decimal(10,7),
	`address` varchar(500),
	`district` varchar(200),
	`contact_phone` varchar(20),
	`order_code` varchar(12) NOT NULL,
	`attributes` json,
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'INACTIVE',
	`approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
	`approval_reject_reason` text,
	`published_at` timestamp(3),
	`view_count` int unsigned NOT NULL DEFAULT 0,
	`promotion_tier` tinyint unsigned NOT NULL DEFAULT 0,
	`promotion_until` timestamp(3),
	`promotion_discount_percent` decimal(5,2),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `classified_listings_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_classified_listings_order_code` UNIQUE(`order_code`)
);
--> statement-breakpoint
CREATE TABLE `content_comments` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`entity_type` enum('FEED_ITEM','ARTICLE') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`body` text NOT NULL,
	`approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
	`reply_to_id` bigint unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `content_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `content_reactions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`entity_type` enum('FEED_ITEM','ARTICLE') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`reaction_type` varchar(32) NOT NULL DEFAULT 'LIKE',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `content_reactions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_content_reactions_user_entity` UNIQUE(`user_id`,`entity_type`,`entity_id`)
);
--> statement-breakpoint
CREATE TABLE `conversation_members` (
	`conversation_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`role` enum('OWNER','ADMIN','MEMBER') NOT NULL DEFAULT 'MEMBER',
	`last_read_message_id` bigint unsigned,
	`last_read_at` timestamp(3),
	`unread_count` int unsigned NOT NULL DEFAULT 0,
	`notification_level` enum('ALL','MENTIONS','NONE') NOT NULL DEFAULT 'ALL',
	`is_pinned` boolean NOT NULL DEFAULT false,
	`is_hidden` boolean NOT NULL DEFAULT false,
	`hidden_at` timestamp(3),
	`muted_until` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`left_at` timestamp(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_conversation_members` PRIMARY KEY(`conversation_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `conversation_messages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`conversation_id` bigint unsigned NOT NULL,
	`sender_user_id` bigint unsigned NOT NULL,
	`kind` enum('TEXT','SYSTEM','ATTACHMENT','LISTING_CARD') NOT NULL DEFAULT 'TEXT',
	`body` text,
	`metadata` json,
	`reply_to_id` bigint unsigned,
	`client_message_id` varchar(36),
	`edited_at` timestamp(3),
	`deleted_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `conversation_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `conversations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`public_id` char(36) NOT NULL,
	`kind` enum('DIRECT','GROUP','LISTING','SUPPORT','BROADCAST') NOT NULL DEFAULT 'DIRECT',
	`title` varchar(255),
	`avatar_path` varchar(512),
	`context_type` enum('NONE','CLASSIFIED','OWNER_PRODUCT') NOT NULL DEFAULT 'NONE',
	`context_id` bigint unsigned,
	`created_by_user_id` bigint unsigned,
	`last_message_id` bigint unsigned,
	`last_message_at` timestamp(3),
	`last_message_preview` varchar(255),
	`member_count` int unsigned NOT NULL DEFAULT 0,
	`message_count` bigint unsigned NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`archived_at` timestamp(3),
	CONSTRAINT `conversations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_conversations_public_id` UNIQUE(`public_id`)
);
--> statement-breakpoint
CREATE TABLE `device_tokens` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`token` varchar(512) NOT NULL,
	`platform` enum('android','ios','web') NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `device_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_device_tokens_token` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `entity_metrics` (
	`entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','SERVICE_REQUEST','MARKET_HUB') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`view_count` int unsigned NOT NULL DEFAULT 0,
	`unique_view_count` int unsigned NOT NULL DEFAULT 0,
	`impression_count` int unsigned NOT NULL DEFAULT 0,
	`click_count` int unsigned NOT NULL DEFAULT 0,
	`contact_count` int unsigned NOT NULL DEFAULT 0,
	`share_count` int unsigned NOT NULL DEFAULT 0,
	`save_count` int unsigned NOT NULL DEFAULT 0,
	`last_viewed_at` timestamp(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_entity_metrics` PRIMARY KEY(`entity_type`,`entity_id`)
);
--> statement-breakpoint
CREATE TABLE `equipment_service_quotes` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`request_id` bigint unsigned NOT NULL,
	`provider_user_id` bigint unsigned NOT NULL,
	`quoted_price` decimal(15,2) NOT NULL,
	`message` varchar(500),
	`status` enum('PENDING','ACCEPTED','REJECTED','WITHDRAWN') NOT NULL DEFAULT 'PENDING',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `equipment_service_quotes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `equipment_service_requests` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`equipment_type_id` int unsigned NOT NULL,
	`city_id` int unsigned,
	`title` varchar(255) NOT NULL,
	`description` text,
	`needed_from` date,
	`needed_to` date,
	`status` enum('OPEN','QUOTED','ACCEPTED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'OPEN',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `equipment_service_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `equipment_types` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`kind` enum('TRACTOR','DRONE','SPRAYER','COMBINE','HARVESTER','LOADER','OTHER') NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`category_id` int unsigned,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `equipment_types_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_equipment_types_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `event_media` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`event_id` bigint unsigned NOT NULL,
	`file_path` varchar(512) NOT NULL,
	`media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `event_media_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`starts_at` timestamp(3) NOT NULL,
	`ends_at` timestamp(3),
	`location` varchar(255),
	`description` text,
	`executor` varchar(255),
	`sponsor` varchar(255),
	`category` varchar(100),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `events_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_events_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `feed_item_frames` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`feed_item_id` bigint unsigned NOT NULL,
	`title` varchar(255),
	`body` text,
	`media_path` varchar(512),
	`media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT'),
	`duration_seconds` int unsigned,
	`link_url` varchar(500),
	`link_target_type` enum('URL','PROPERTY','CLASSIFIED','ARTICLE','FEED_ITEM'),
	`link_target_id` bigint unsigned,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `feed_item_frames_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `feed_items` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`author_user_id` bigint unsigned NOT NULL,
	`category_id` int unsigned NOT NULL,
	`format` enum('STORY','GALLERY','SHORT_VIDEO','SINGLE_CARD') NOT NULL DEFAULT 'STORY',
	`title` varchar(255) NOT NULL,
	`summary` text,
	`cover_image_path` varchar(512),
	`cta_url` varchar(500),
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'INACTIVE',
	`approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
	`published_at` timestamp(3),
	`view_count` int unsigned NOT NULL DEFAULT 0,
	`featured_sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `feed_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `follows` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`follower_id` bigint unsigned NOT NULL,
	`following_id` bigint unsigned NOT NULL,
	`status` enum('PENDING','FOLLOWING','UNFOLLOWED') NOT NULL DEFAULT 'PENDING',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `follows_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_follows_follower_following` UNIQUE(`follower_id`,`following_id`)
);
--> statement-breakpoint
CREATE TABLE `listing_equipment_profiles` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`entity_type` enum('CLASSIFIED','OWNER_PRODUCT') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`equipment_kind` enum('TRACTOR','DRONE','SPRAYER','COMBINE','HARVESTER','LOADER','OTHER') NOT NULL,
	`brand` varchar(100),
	`model` varchar(100),
	`manufacture_year` smallint unsigned,
	`operating_hours` int unsigned,
	`horsepower` int unsigned,
	`drone_flight_hours` int unsigned,
	`payload_kg` int unsigned,
	`metadata` json,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `listing_equipment_profiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_listing_equipment_profiles_entity` UNIQUE(`entity_type`,`entity_id`)
);
--> statement-breakpoint
CREATE TABLE `listing_reviews` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`entity_type` enum('CLASSIFIED','OWNER_PRODUCT') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`score` tinyint unsigned,
	`body` text NOT NULL,
	`reply_to_id` bigint unsigned,
	`approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `listing_reviews_id` PRIMARY KEY(`id`)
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
CREATE TABLE `notification_dismissals` (
	`user_id` bigint unsigned NOT NULL,
	`notification_id` bigint unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_notification_dismissals` PRIMARY KEY(`user_id`,`notification_id`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned,
	`type` enum('ORDER','ORDER_STATUS','PAYMENT','VENDOR_APPROVAL','PRODUCT_APPROVAL','LISTING_APPROVAL','COMMENT_APPROVAL','RATING','SYSTEM','PROMOTION','MESSAGE') NOT NULL,
	`status` enum('UNREAD','READ') NOT NULL DEFAULT 'UNREAD',
	`title` varchar(255) NOT NULL,
	`message` text NOT NULL,
	`action_url` varchar(500),
	`metadata` json,
	`read_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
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
CREATE TABLE `owner_product_registration_media` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`registration_id` bigint unsigned NOT NULL,
	`file_path` varchar(512) NOT NULL,
	`media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `owner_product_registration_media_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `owner_product_registrations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`category_id` int unsigned,
	`city_id` int unsigned,
	`title` varchar(255),
	`description` text,
	`phone` varchar(20),
	`order_code` varchar(12) NOT NULL,
	`price` decimal(12,2) NOT NULL DEFAULT '0',
	`weight` decimal(12,3),
	`latitude` decimal(10,7),
	`longitude` decimal(10,7),
	`address` varchar(500),
	`district` varchar(200),
	`planted_at` timestamp(3),
	`harvested_at` timestamp(3),
	`is_fixed_price` boolean NOT NULL DEFAULT true,
	`is_exchangeable` boolean NOT NULL DEFAULT false,
	`discount` decimal(5,2),
	`published_at` timestamp(3),
	`view_count` int unsigned NOT NULL DEFAULT 0,
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'INACTIVE',
	`approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
	`approval_reject_reason` text,
	`promotion_tier` tinyint unsigned NOT NULL DEFAULT 0,
	`promotion_until` timestamp(3),
	`promotion_discount_percent` decimal(5,2),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `owner_product_registrations_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_opr_order_code` UNIQUE(`order_code`)
);
--> statement-breakpoint
CREATE TABLE `platform_settings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(100) NOT NULL,
	`value` json NOT NULL,
	`description` text,
	`updated_by` bigint unsigned,
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `platform_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_platform_settings_key` UNIQUE(`key`)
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
CREATE TABLE `provinces` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `provinces_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_provinces_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `reports` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`reporter_user_id` bigint unsigned,
	`entity_type` enum('LISTING','FEED_ITEM','ARTICLE','MEDIA_ASSET','REVIEW','MESSAGE','USER'),
	`entity_id` bigint unsigned,
	`description` text,
	`status` enum('OPEN','IN_PROGRESS','RESOLVED','DISMISSED') NOT NULL DEFAULT 'OPEN',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `search_events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned,
	`term` varchar(100) NOT NULL,
	`resource` enum('listings','classified','equipment','feed','articles','market_prices') NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `search_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tags` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`scope` enum('CONTENT') NOT NULL DEFAULT 'CONTENT',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_tags_slug_scope` UNIQUE(`slug`,`scope`)
);
--> statement-breakpoint
CREATE TABLE `ticket_messages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`ticket_id` bigint unsigned NOT NULL,
	`sender_id` bigint unsigned NOT NULL,
	`body` text NOT NULL,
	`is_internal` boolean NOT NULL DEFAULT false,
	`attachments` json,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tickets` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`ticket_number` varchar(30) NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`assigned_to_id` bigint unsigned,
	`subject` varchar(255) NOT NULL,
	`category` enum('GENERAL','LISTING','ORDER','PAYMENT','TECHNICAL','ACCOUNT') NOT NULL DEFAULT 'GENERAL',
	`priority` enum('LOW','MEDIUM','HIGH','URGENT') NOT NULL DEFAULT 'MEDIUM',
	`status` enum('OPEN','IN_PROGRESS','WAITING_USER','RESOLVED','CLOSED') NOT NULL DEFAULT 'OPEN',
	`related_order_id` bigint unsigned,
	`related_classified_listing_id` bigint unsigned,
	`related_owner_product_id` bigint unsigned,
	`closed_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `tickets_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_tickets_ticket_number` UNIQUE(`ticket_number`)
);
--> statement-breakpoint
CREATE TABLE `tokens` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`revoked` boolean NOT NULL DEFAULT false,
	`user_agent` varchar(500),
	`ip` varchar(45),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_tokens_token_hash` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `track_events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`session_id` bigint unsigned,
	`user_id` bigint unsigned,
	`event_type` enum('VIEW','IMPRESSION','CLICK','CONTACT','SHARE','SAVE') NOT NULL,
	`entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','SERVICE_REQUEST','MARKET_HUB') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`dedupe_key` varchar(191),
	`referrer_path` varchar(500),
	`metadata` json,
	`event_date` date NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `track_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_track_events_dedupe_key` UNIQUE(`dedupe_key`)
);
--> statement-breakpoint
CREATE TABLE `user_legacy_ids` (
	`user_id` bigint unsigned NOT NULL,
	`source` enum('MAIN') NOT NULL,
	`legacy_id` bigint unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_user_legacy_ids` PRIMARY KEY(`source`,`legacy_id`),
	CONSTRAINT `uk_user_legacy_ids_user_source` UNIQUE(`user_id`,`source`)
);
--> statement-breakpoint
CREATE TABLE `user_saved_items` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`entity_type` enum('CLASSIFIED','OWNER_PRODUCT','SERVICE_REQUEST','FEED_ITEM','ARTICLE') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `user_saved_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_user_saved_items` UNIQUE(`user_id`,`entity_type`,`entity_id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`first_name` varchar(100),
	`last_name` varchar(100),
	`phone` varchar(20) NOT NULL,
	`email` varchar(255),
	`username` varchar(50),
	`password` varchar(255),
	`avatar` varchar(500) NOT NULL DEFAULT 'public/avatars/default.webp',
	`role` enum('SUPER_ADMIN','ADMIN','SELLER','CUSTOMER','VERIFIED_CUSTOMER') NOT NULL DEFAULT 'CUSTOMER',
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
	`is_verified` boolean NOT NULL DEFAULT false,
	`is_banned` boolean NOT NULL DEFAULT false,
	`ban_reason` text,
	`ban_expiry` timestamp(3),
	`banned_at` timestamp(3),
	`response_status` enum('AVAILABLE','BUSY') NOT NULL DEFAULT 'AVAILABLE',
	`sms_notifications_enabled` boolean NOT NULL DEFAULT true,
	`otp_code` varchar(10),
	`otp_expiry` timestamp(3),
	`otp_try_count` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_users_phone` UNIQUE(`phone`),
	CONSTRAINT `uk_users_username` UNIQUE(`username`)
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
CREATE TABLE `video_tags` (
	`video_id` bigint unsigned NOT NULL,
	`tag_id` bigint unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_video_tags` PRIMARY KEY(`video_id`,`tag_id`)
);
--> statement-breakpoint
CREATE TABLE `videos` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`public_id` char(36) NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`title` varchar(255),
	`description` text,
	`entity_type` enum('NONE','CLASSIFIED','OWNER_PRODUCT') NOT NULL DEFAULT 'NONE',
	`entity_id` bigint unsigned,
	`status` enum('pending_upload','uploading','converting','ready','failed') NOT NULL DEFAULT 'pending_upload',
	`upload_token` char(36) NOT NULL,
	`arvan_channel_id` varchar(128) NOT NULL,
	`arvan_file_id` varchar(255),
	`arvan_video_id` varchar(128),
	`arvan_upload_url` varchar(1024),
	`player_url` varchar(1024),
	`hls_url` varchar(1024),
	`mp4_url` varchar(1024),
	`thumbnail_url` varchar(1024),
	`duration_sec` int unsigned,
	`size_bytes` bigint unsigned,
	`published_at` timestamp(3),
	`view_count` int unsigned NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `videos_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_videos_public_id` UNIQUE(`public_id`),
	CONSTRAINT `uk_videos_upload_token` UNIQUE(`upload_token`)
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
ALTER TABLE `anonymous_sessions` ADD CONSTRAINT `anonymous_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `article_tags` ADD CONSTRAINT `article_tags_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `article_tags` ADD CONSTRAINT `article_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_author_user_id_users_id_fk` FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_user_id_users_id_fk` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `cities` ADD CONSTRAINT `cities_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `classified_listing_media` ADD CONSTRAINT `classified_listing_media_listing_id_classified_listings_id_fk` FOREIGN KEY (`listing_id`) REFERENCES `classified_listings`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `classified_listings` ADD CONSTRAINT `classified_listings_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `classified_listings` ADD CONSTRAINT `classified_listings_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `classified_listings` ADD CONSTRAINT `classified_listings_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `classified_listings` ADD CONSTRAINT `classified_listings_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `content_comments` ADD CONSTRAINT `content_comments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `content_reactions` ADD CONSTRAINT `content_reactions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `conversation_members` ADD CONSTRAINT `conversation_members_conversation_id_conversations_id_fk` FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `conversation_members` ADD CONSTRAINT `conversation_members_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `conversation_messages` ADD CONSTRAINT `conversation_messages_conversation_id_conversations_id_fk` FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `conversation_messages` ADD CONSTRAINT `conversation_messages_sender_user_id_users_id_fk` FOREIGN KEY (`sender_user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `conversations` ADD CONSTRAINT `conversations_created_by_user_id_users_id_fk` FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `device_tokens` ADD CONSTRAINT `device_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_quotes` ADD CONSTRAINT `equipment_service_quotes_provider_user_id_users_id_fk` FOREIGN KEY (`provider_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_quotes` ADD CONSTRAINT `fk_esq_request` FOREIGN KEY (`request_id`) REFERENCES `equipment_service_requests`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD CONSTRAINT `equipment_service_requests_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD CONSTRAINT `equipment_service_requests_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD CONSTRAINT `fk_esr_equipment_type` FOREIGN KEY (`equipment_type_id`) REFERENCES `equipment_types`(`id`) ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_types` ADD CONSTRAINT `equipment_types_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `event_media` ADD CONSTRAINT `event_media_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `feed_item_frames` ADD CONSTRAINT `feed_item_frames_feed_item_id_feed_items_id_fk` FOREIGN KEY (`feed_item_id`) REFERENCES `feed_items`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `feed_items` ADD CONSTRAINT `feed_items_author_user_id_users_id_fk` FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `feed_items` ADD CONSTRAINT `feed_items_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `follows` ADD CONSTRAINT `follows_follower_id_users_id_fk` FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `follows` ADD CONSTRAINT `follows_following_id_users_id_fk` FOREIGN KEY (`following_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `listing_reviews` ADD CONSTRAINT `listing_reviews_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hub_tracked_items` ADD CONSTRAINT `market_hub_tracked_items_hub_id_market_hubs_id_fk` FOREIGN KEY (`hub_id`) REFERENCES `market_hubs`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hub_tracked_items` ADD CONSTRAINT `market_hub_tracked_items_commodity_id_price_commodities_id_fk` FOREIGN KEY (`commodity_id`) REFERENCES `price_commodities`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hub_tracked_items` ADD CONSTRAINT `fk_mhti_variant` FOREIGN KEY (`variant_id`) REFERENCES `price_commodity_variants`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hubs` ADD CONSTRAINT `market_hubs_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_hubs` ADD CONSTRAINT `market_hubs_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_price_snapshots` ADD CONSTRAINT `market_price_snapshots_hub_id_market_hubs_id_fk` FOREIGN KEY (`hub_id`) REFERENCES `market_hubs`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_price_snapshots` ADD CONSTRAINT `market_price_snapshots_commodity_id_price_commodities_id_fk` FOREIGN KEY (`commodity_id`) REFERENCES `price_commodities`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_price_snapshots` ADD CONSTRAINT `market_price_snapshots_variant_id_price_commodity_variants_id_fk` FOREIGN KEY (`variant_id`) REFERENCES `price_commodity_variants`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `market_price_snapshots` ADD CONSTRAINT `market_price_snapshots_created_by_user_id_users_id_fk` FOREIGN KEY (`created_by_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `notification_dismissals` ADD CONSTRAINT `notification_dismissals_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `notification_dismissals` ADD CONSTRAINT `notification_dismissals_notification_id_notifications_id_fk` FOREIGN KEY (`notification_id`) REFERENCES `notifications`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_buyer_user_id_users_id_fk` FOREIGN KEY (`buyer_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `owner_product_registration_media` ADD CONSTRAINT `fk_oprm_registration` FOREIGN KEY (`registration_id`) REFERENCES `owner_product_registrations`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD CONSTRAINT `owner_product_registrations_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD CONSTRAINT `owner_product_registrations_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD CONSTRAINT `owner_product_registrations_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `platform_settings` ADD CONSTRAINT `platform_settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `price_commodities` ADD CONSTRAINT `price_commodities_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `price_commodity_variants` ADD CONSTRAINT `price_commodity_variants_commodity_id_price_commodities_id_fk` FOREIGN KEY (`commodity_id`) REFERENCES `price_commodities`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `product_media` ADD CONSTRAINT `product_media_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `products` ADD CONSTRAINT `products_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `reports` ADD CONSTRAINT `reports_reporter_user_id_users_id_fk` FOREIGN KEY (`reporter_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `ticket_messages` ADD CONSTRAINT `ticket_messages_ticket_id_tickets_id_fk` FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `ticket_messages` ADD CONSTRAINT `ticket_messages_sender_id_users_id_fk` FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_assigned_to_id_users_id_fk` FOREIGN KEY (`assigned_to_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_related_order_id_orders_id_fk` FOREIGN KEY (`related_order_id`) REFERENCES `orders`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_related_classified_listing_id_classified_listings_id_fk` FOREIGN KEY (`related_classified_listing_id`) REFERENCES `classified_listings`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `fk_tickets_owner_product` FOREIGN KEY (`related_owner_product_id`) REFERENCES `owner_product_registrations`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tokens` ADD CONSTRAINT `tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `track_events` ADD CONSTRAINT `track_events_session_id_anonymous_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `anonymous_sessions`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `track_events` ADD CONSTRAINT `track_events_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `user_legacy_ids` ADD CONSTRAINT `user_legacy_ids_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `user_saved_items` ADD CONSTRAINT `user_saved_items_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `vendor_media` ADD CONSTRAINT `vendor_media_vendor_id_vendors_id_fk` FOREIGN KEY (`vendor_id`) REFERENCES `vendors`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `vendors` ADD CONSTRAINT `vendors_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `video_tags` ADD CONSTRAINT `video_tags_video_id_videos_id_fk` FOREIGN KEY (`video_id`) REFERENCES `videos`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `video_tags` ADD CONSTRAINT `video_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `videos` ADD CONSTRAINT `videos_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `wallet_transactions` ADD CONSTRAINT `wallet_transactions_wallet_id_wallets_id_fk` FOREIGN KEY (`wallet_id`) REFERENCES `wallets`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `wallet_transactions` ADD CONSTRAINT `wallet_transactions_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `wallets` ADD CONSTRAINT `wallets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_anonymous_sessions_visitor_hash` ON `anonymous_sessions` (`visitor_hash`);--> statement-breakpoint
CREATE INDEX `ix_anonymous_sessions_user_id` ON `anonymous_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_anonymous_sessions_last_seen_at` ON `anonymous_sessions` (`last_seen_at`);--> statement-breakpoint
CREATE INDEX `ix_article_tags_tag_id` ON `article_tags` (`tag_id`);--> statement-breakpoint
CREATE INDEX `ix_articles_publishable_feed` ON `articles` (`status`,`approval_status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_articles_author_id` ON `articles` (`author_user_id`);--> statement-breakpoint
CREATE INDEX `ix_articles_kind_feed` ON `articles` (`kind`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_articles_blog_priority` ON `articles` (`blog_priority`);--> statement-breakpoint
CREATE INDEX `ix_audit_logs_actor_user_id` ON `audit_logs` (`actor_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_audit_logs_category_created` ON `audit_logs` (`category`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_audit_logs_entity` ON `audit_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_audit_logs_created_at` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_categories_parent_id` ON `categories` (`parent_id`);--> statement-breakpoint
CREATE INDEX `ix_categories_domain` ON `categories` (`domain`);--> statement-breakpoint
CREATE INDEX `ix_cities_province_id` ON `cities` (`province_id`);--> statement-breakpoint
CREATE INDEX `ix_cities_is_active` ON `cities` (`is_active`);--> statement-breakpoint
CREATE INDEX `ix_cities_sort_order` ON `cities` (`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_clm_listing_sort` ON `classified_listing_media` (`listing_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_user_id` ON `classified_listings` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_feed` ON `classified_listings` (`status`,`approval_status`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_publishable_feed` ON `classified_listings` (`status`,`approval_status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_city_feed` ON `classified_listings` (`city_id`,`status`,`approval_status`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_category_feed` ON `classified_listings` (`category_id`,`status`,`approval_status`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_created_at` ON `classified_listings` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_promotion_feed` ON `classified_listings` (`promotion_tier`,`promotion_until`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_content_comments_entity` ON `content_comments` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_content_comments_user_id` ON `content_comments` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_content_comments_approval` ON `content_comments` (`approval_status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_content_reactions_entity` ON `content_reactions` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_conversation_members_user_inbox` ON `conversation_members` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `ix_conversation_members_user_unread` ON `conversation_members` (`user_id`,`unread_count`);--> statement-breakpoint
CREATE INDEX `ix_conversation_messages_thread` ON `conversation_messages` (`conversation_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_conversation_messages_thread_id` ON `conversation_messages` (`conversation_id`,`id`);--> statement-breakpoint
CREATE INDEX `ix_conversation_messages_sender` ON `conversation_messages` (`sender_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_conversations_last_message_at` ON `conversations` (`last_message_at`);--> statement-breakpoint
CREATE INDEX `ix_conversations_created_by` ON `conversations` (`created_by_user_id`);--> statement-breakpoint
CREATE INDEX `ix_conversations_context` ON `conversations` (`context_type`,`context_id`);--> statement-breakpoint
CREATE INDEX `ix_device_tokens_user_id` ON `device_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_entity_metrics_view_count` ON `entity_metrics` (`view_count`);--> statement-breakpoint
CREATE INDEX `ix_entity_metrics_last_viewed_at` ON `entity_metrics` (`last_viewed_at`);--> statement-breakpoint
CREATE INDEX `ix_esq_request_id` ON `equipment_service_quotes` (`request_id`);--> statement-breakpoint
CREATE INDEX `ix_esq_provider_user_id` ON `equipment_service_quotes` (`provider_user_id`);--> statement-breakpoint
CREATE INDEX `ix_esr_user_id` ON `equipment_service_requests` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_esr_status` ON `equipment_service_requests` (`status`);--> statement-breakpoint
CREATE INDEX `ix_event_media_event_sort` ON `event_media` (`event_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_events_upcoming_feed` ON `events` (`starts_at`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `ix_feed_item_frames_feed_sort` ON `feed_item_frames` (`feed_item_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_feed_items_feed` ON `feed_items` (`status`,`approval_status`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_feed_items_publishable_feed` ON `feed_items` (`status`,`approval_status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_feed_items_author_id` ON `feed_items` (`author_user_id`);--> statement-breakpoint
CREATE INDEX `ix_feed_items_category_id` ON `feed_items` (`category_id`);--> statement-breakpoint
CREATE INDEX `ix_follows_following_id` ON `follows` (`following_id`,`status`);--> statement-breakpoint
CREATE INDEX `ix_listing_reviews_entity` ON `listing_reviews` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_listing_reviews_user_id` ON `listing_reviews` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_listing_reviews_reply_to` ON `listing_reviews` (`reply_to_id`);--> statement-breakpoint
CREATE INDEX `ix_listing_reviews_approval` ON `listing_reviews` (`approval_status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_market_hub_tracked_items_hub_order` ON `market_hub_tracked_items` (`hub_id`,`display_order`);--> statement-breakpoint
CREATE INDEX `ix_market_hubs_province_id` ON `market_hubs` (`province_id`);--> statement-breakpoint
CREATE INDEX `ix_market_hubs_city_id` ON `market_hubs` (`city_id`);--> statement-breakpoint
CREATE INDEX `ix_market_price_snapshots_hub_date` ON `market_price_snapshots` (`hub_id`,`effective_date`);--> statement-breakpoint
CREATE INDEX `ix_market_price_snapshots_commodity_date` ON `market_price_snapshots` (`commodity_id`,`effective_date`);--> statement-breakpoint
CREATE INDEX `ix_market_price_snapshots_created_at` ON `market_price_snapshots` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_notifications_user_id` ON `notifications` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_notifications_type` ON `notifications` (`type`);--> statement-breakpoint
CREATE INDEX `ix_notifications_user_status_created` ON `notifications` (`user_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_notifications_status_created` ON `notifications` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_notifications_deleted_at` ON `notifications` (`deleted_at`);--> statement-breakpoint
CREATE INDEX `ix_order_items_order_id` ON `order_items` (`order_id`);--> statement-breakpoint
CREATE INDEX `ix_order_items_product_id` ON `order_items` (`product_id`);--> statement-breakpoint
CREATE INDEX `ix_orders_buyer_id` ON `orders` (`buyer_user_id`);--> statement-breakpoint
CREATE INDEX `ix_orders_vendor_id` ON `orders` (`vendor_id`);--> statement-breakpoint
CREATE INDEX `ix_orders_status` ON `orders` (`status`,`payment_status`);--> statement-breakpoint
CREATE INDEX `ix_orders_created_at` ON `orders` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_oprm_registration_sort` ON `owner_product_registration_media` (`registration_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_opr_user_id` ON `owner_product_registrations` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_opr_city_id` ON `owner_product_registrations` (`city_id`);--> statement-breakpoint
CREATE INDEX `ix_opr_published_at` ON `owner_product_registrations` (`published_at`);--> statement-breakpoint
CREATE INDEX `ix_owner_product_registrations_publishable_feed` ON `owner_product_registrations` (`status`,`approval_status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_opr_category_feed` ON `owner_product_registrations` (`category_id`,`status`,`approval_status`);--> statement-breakpoint
CREATE INDEX `ix_opr_created_at` ON `owner_product_registrations` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_opr_promotion_feed` ON `owner_product_registrations` (`promotion_tier`,`promotion_until`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_platform_settings_updated_by` ON `platform_settings` (`updated_by`);--> statement-breakpoint
CREATE INDEX `ix_price_commodities_parent_id` ON `price_commodities` (`parent_id`);--> statement-breakpoint
CREATE INDEX `ix_price_commodities_category_id` ON `price_commodities` (`category_id`);--> statement-breakpoint
CREATE INDEX `ix_price_commodity_variants_commodity_id` ON `price_commodity_variants` (`commodity_id`);--> statement-breakpoint
CREATE INDEX `ix_product_media_product_sort` ON `product_media` (`product_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_products_vendor_id` ON `products` (`vendor_id`);--> statement-breakpoint
CREATE INDEX `ix_products_category_id` ON `products` (`category_id`);--> statement-breakpoint
CREATE INDEX `ix_products_status` ON `products` (`status`);--> statement-breakpoint
CREATE INDEX `ix_provinces_is_active` ON `provinces` (`is_active`);--> statement-breakpoint
CREATE INDEX `ix_provinces_sort_order` ON `provinces` (`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_reports_status_created` ON `reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_reports_entity` ON `reports` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_search_events_user_id` ON `search_events` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_search_events_term` ON `search_events` (`term`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_search_events_created_at` ON `search_events` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_tags_scope_name` ON `tags` (`scope`,`name`);--> statement-breakpoint
CREATE INDEX `ix_ticket_messages_ticket_id` ON `ticket_messages` (`ticket_id`);--> statement-breakpoint
CREATE INDEX `ix_ticket_messages_sender_id` ON `ticket_messages` (`sender_id`);--> statement-breakpoint
CREATE INDEX `ix_ticket_messages_ticket_created` ON `ticket_messages` (`ticket_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_tickets_user_id` ON `tickets` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_tickets_assigned_to_id` ON `tickets` (`assigned_to_id`);--> statement-breakpoint
CREATE INDEX `ix_tickets_status_priority` ON `tickets` (`status`,`priority`);--> statement-breakpoint
CREATE INDEX `ix_tickets_status_created` ON `tickets` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_tickets_deleted_at` ON `tickets` (`deleted_at`);--> statement-breakpoint
CREATE INDEX `ix_tokens_user_id` ON `tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_tokens_user_active` ON `tokens` (`user_id`,`revoked`,`expires_at`);--> statement-breakpoint
CREATE INDEX `ix_tokens_expires_at` ON `tokens` (`expires_at`);--> statement-breakpoint
CREATE INDEX `ix_track_events_entity` ON `track_events` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_track_events_session_id` ON `track_events` (`session_id`);--> statement-breakpoint
CREATE INDEX `ix_track_events_user_id` ON `track_events` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_track_events_event_type` ON `track_events` (`event_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_track_events_event_date` ON `track_events` (`event_date`,`event_type`);--> statement-breakpoint
CREATE INDEX `ix_user_legacy_ids_legacy_id` ON `user_legacy_ids` (`legacy_id`);--> statement-breakpoint
CREATE INDEX `ix_user_saved_items_entity` ON `user_saved_items` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_users_role` ON `users` (`role`);--> statement-breakpoint
CREATE INDEX `ix_users_status_deleted` ON `users` (`status`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `ix_users_created_at` ON `users` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_users_email` ON `users` (`email`);--> statement-breakpoint
CREATE INDEX `ix_vendor_media_vendor_sort` ON `vendor_media` (`vendor_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_vendors_user_id` ON `vendors` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_vendors_city_id` ON `vendors` (`city_id`);--> statement-breakpoint
CREATE INDEX `ix_video_tags_tag_id` ON `video_tags` (`tag_id`);--> statement-breakpoint
CREATE INDEX `ix_videos_user_id` ON `videos` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_videos_entity` ON `videos` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_videos_status` ON `videos` (`status`);--> statement-breakpoint
CREATE INDEX `ix_videos_arvan_video_id` ON `videos` (`arvan_video_id`);--> statement-breakpoint
CREATE INDEX `ix_videos_created_at` ON `videos` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_videos_public_feed` ON `videos` (`status`,`published_at`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `ix_wallet_transactions_wallet_id` ON `wallet_transactions` (`wallet_id`);--> statement-breakpoint
CREATE INDEX `ix_wallet_transactions_order_id` ON `wallet_transactions` (`order_id`);--> statement-breakpoint
CREATE INDEX `ix_wallet_transactions_type_status` ON `wallet_transactions` (`type`,`status`);--> statement-breakpoint
CREATE INDEX `ix_wallet_transactions_created_at` ON `wallet_transactions` (`created_at`);