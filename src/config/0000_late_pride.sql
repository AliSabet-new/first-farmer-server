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
	`category_id` int unsigned,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`excerpt` text,
	`body` text,
	`cover_image_path` varchar(512),
	`status` enum('DRAFT','PUBLISHED','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
	`approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
	`published_at` timestamp(3),
	`view_count` int unsigned NOT NULL DEFAULT 0,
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
	`domain` enum('CLASSIFIED','ARTICLE','FEED','EQUIPMENT','CORE') NOT NULL DEFAULT 'CORE',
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
	`attributes` json,
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'INACTIVE',
	`approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING',
	`published_at` timestamp(3),
	`view_count` int unsigned NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `classified_listings_id` PRIMARY KEY(`id`)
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
CREATE TABLE `entity_view_events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`entity_type` enum('CLASSIFIED','SERVICE_REQUEST','FEED_ITEM','ARTICLE') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `entity_view_events_id` PRIMARY KEY(`id`)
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
CREATE TABLE `events` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`starts_at` timestamp(3) NOT NULL,
	`ends_at` timestamp(3),
	`location` varchar(255),
	`description` text,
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
CREATE TABLE `notifications` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`type` varchar(64) NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` text NOT NULL,
	`data` json,
	`read_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `owner_product_registrations` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`category_id` int unsigned,
	`title` varchar(255),
	`phone` varchar(20),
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
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `owner_product_registrations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `platform_settings` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`key` varchar(100) NOT NULL,
	`value` json NOT NULL,
	`description` text,
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `platform_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_platform_settings_key` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `provinces` (
	`id` int unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(100) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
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
	`resource` enum('listings','classified','equipment','feed','articles') NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `search_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tags` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_tags_slug` UNIQUE(`slug`)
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
ALTER TABLE `article_tags` ADD CONSTRAINT `article_tags_article_id_articles_id_fk` FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `article_tags` ADD CONSTRAINT `article_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_author_user_id_users_id_fk` FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `articles` ADD CONSTRAINT `articles_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_actor_user_id_users_id_fk` FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `cities` ADD CONSTRAINT `cities_province_id_provinces_id_fk` FOREIGN KEY (`province_id`) REFERENCES `provinces`(`id`) ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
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
ALTER TABLE `equipment_service_quotes` ADD CONSTRAINT `equipment_service_quotes_request_id_equipment_service_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `equipment_service_requests`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_quotes` ADD CONSTRAINT `equipment_service_quotes_provider_user_id_users_id_fk` FOREIGN KEY (`provider_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD CONSTRAINT `equipment_service_requests_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD CONSTRAINT `equipment_service_requests_equipment_type_id_equipment_types_id_fk` FOREIGN KEY (`equipment_type_id`) REFERENCES `equipment_types`(`id`) ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_service_requests` ADD CONSTRAINT `equipment_service_requests_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `equipment_types` ADD CONSTRAINT `equipment_types_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `feed_item_frames` ADD CONSTRAINT `feed_item_frames_feed_item_id_feed_items_id_fk` FOREIGN KEY (`feed_item_id`) REFERENCES `feed_items`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `feed_items` ADD CONSTRAINT `feed_items_author_user_id_users_id_fk` FOREIGN KEY (`author_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `feed_items` ADD CONSTRAINT `feed_items_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE no action ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `follows` ADD CONSTRAINT `follows_follower_id_users_id_fk` FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `follows` ADD CONSTRAINT `follows_following_id_users_id_fk` FOREIGN KEY (`following_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD CONSTRAINT `owner_product_registrations_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD CONSTRAINT `owner_product_registrations_category_id_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `reports` ADD CONSTRAINT `reports_reporter_user_id_users_id_fk` FOREIGN KEY (`reporter_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tokens` ADD CONSTRAINT `tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `user_saved_items` ADD CONSTRAINT `user_saved_items_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_categories_parent_id` ON `categories` (`parent_id`);--> statement-breakpoint
CREATE INDEX `ix_categories_domain` ON `categories` (`domain`);--> statement-breakpoint
CREATE INDEX `ix_cities_province_id` ON `cities` (`province_id`);--> statement-breakpoint
CREATE INDEX `ix_clm_listing_sort` ON `classified_listing_media` (`listing_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_user_id` ON `classified_listings` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_feed` ON `classified_listings` (`status`,`approval_status`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_esq_request_id` ON `equipment_service_quotes` (`request_id`);--> statement-breakpoint
CREATE INDEX `ix_esq_provider_user_id` ON `equipment_service_quotes` (`provider_user_id`);--> statement-breakpoint
CREATE INDEX `ix_esr_user_id` ON `equipment_service_requests` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_esr_status` ON `equipment_service_requests` (`status`);--> statement-breakpoint
CREATE INDEX `ix_feed_item_frames_feed_sort` ON `feed_item_frames` (`feed_item_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `ix_feed_items_feed` ON `feed_items` (`status`,`approval_status`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_opr_user_id` ON `owner_product_registrations` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_opr_published_at` ON `owner_product_registrations` (`published_at`);--> statement-breakpoint
CREATE INDEX `ix_tokens_user_id` ON `tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_users_role` ON `users` (`role`);