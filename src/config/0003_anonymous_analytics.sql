DROP TABLE IF EXISTS `entity_view_events`;--> statement-breakpoint
CREATE TABLE `anonymous_sessions` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`public_id` char(36) NOT NULL,
	`visitor_hash` varchar(64) NOT NULL,
	`user_id` bigint unsigned,
	`platform` enum('web','android','ios','unknown') NOT NULL DEFAULT 'unknown',
	`user_agent` varchar(512),
	`first_seen_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`last_seen_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `anonymous_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_anonymous_sessions_public_id` UNIQUE(`public_id`)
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
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `track_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_track_events_dedupe_key` UNIQUE(`dedupe_key`)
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
ALTER TABLE `anonymous_sessions` ADD CONSTRAINT `anonymous_sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `track_events` ADD CONSTRAINT `track_events_session_id_anonymous_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `anonymous_sessions`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `track_events` ADD CONSTRAINT `track_events_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_anonymous_sessions_visitor_hash` ON `anonymous_sessions` (`visitor_hash`);--> statement-breakpoint
CREATE INDEX `ix_anonymous_sessions_user_id` ON `anonymous_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_anonymous_sessions_last_seen_at` ON `anonymous_sessions` (`last_seen_at`);--> statement-breakpoint
CREATE INDEX `ix_track_events_entity` ON `track_events` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_track_events_session_id` ON `track_events` (`session_id`);--> statement-breakpoint
CREATE INDEX `ix_track_events_user_id` ON `track_events` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_track_events_event_type` ON `track_events` (`event_type`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_entity_metrics_view_count` ON `entity_metrics` (`view_count`);--> statement-breakpoint
CREATE INDEX `ix_entity_metrics_last_viewed_at` ON `entity_metrics` (`last_viewed_at`);
