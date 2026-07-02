CREATE TABLE `user_legacy_ids` (
	`user_id` bigint unsigned NOT NULL,
	`source` enum('MAIN') NOT NULL,
	`legacy_id` bigint unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_user_legacy_ids` PRIMARY KEY(`source`,`legacy_id`)
);
--> statement-breakpoint
ALTER TABLE `user_legacy_ids` ADD CONSTRAINT `user_legacy_ids_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX `uk_user_legacy_ids_user_source` ON `user_legacy_ids` (`user_id`,`source`);--> statement-breakpoint
CREATE INDEX `ix_user_legacy_ids_legacy_id` ON `user_legacy_ids` (`legacy_id`);--> statement-breakpoint
CREATE INDEX `ix_users_status_deleted` ON `users` (`status`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `ix_users_created_at` ON `users` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_users_email` ON `users` (`email`);--> statement-breakpoint
CREATE INDEX `ix_tokens_user_active` ON `tokens` (`user_id`,`revoked`,`expires_at`);--> statement-breakpoint
CREATE INDEX `ix_tokens_expires_at` ON `tokens` (`expires_at`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_publishable_feed` ON `classified_listings` (`status`,`approval_status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_city_feed` ON `classified_listings` (`city_id`,`status`,`approval_status`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_category_feed` ON `classified_listings` (`category_id`,`status`,`approval_status`);--> statement-breakpoint
CREATE INDEX `ix_classified_listings_created_at` ON `classified_listings` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_owner_product_registrations_publishable_feed` ON `owner_product_registrations` (`status`,`approval_status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_opr_category_feed` ON `owner_product_registrations` (`category_id`,`status`,`approval_status`);--> statement-breakpoint
CREATE INDEX `ix_opr_created_at` ON `owner_product_registrations` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_feed_items_publishable_feed` ON `feed_items` (`status`,`approval_status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_feed_items_author_id` ON `feed_items` (`author_user_id`);--> statement-breakpoint
CREATE INDEX `ix_feed_items_category_id` ON `feed_items` (`category_id`);--> statement-breakpoint
CREATE INDEX `ix_articles_publishable_feed` ON `articles` (`status`,`approval_status`,`deleted_at`,`published_at`);--> statement-breakpoint
CREATE INDEX `ix_articles_author_id` ON `articles` (`author_user_id`);--> statement-breakpoint
CREATE INDEX `ix_articles_category_id` ON `articles` (`category_id`);--> statement-breakpoint
CREATE INDEX `ix_content_reactions_entity` ON `content_reactions` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_content_comments_entity` ON `content_comments` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_content_comments_user_id` ON `content_comments` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_content_comments_approval` ON `content_comments` (`approval_status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_conversations_last_message_at` ON `conversations` (`last_message_at`);--> statement-breakpoint
CREATE INDEX `ix_conversations_created_by` ON `conversations` (`created_by_user_id`);--> statement-breakpoint
CREATE INDEX `ix_conversations_context` ON `conversations` (`context_type`,`context_id`);--> statement-breakpoint
CREATE INDEX `ix_conversation_members_user_inbox` ON `conversation_members` (`user_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `ix_conversation_members_user_unread` ON `conversation_members` (`user_id`,`unread_count`);--> statement-breakpoint
CREATE INDEX `ix_conversation_messages_thread` ON `conversation_messages` (`conversation_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_conversation_messages_thread_id` ON `conversation_messages` (`conversation_id`,`id`);--> statement-breakpoint
CREATE INDEX `ix_conversation_messages_sender` ON `conversation_messages` (`sender_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_user_saved_items_entity` ON `user_saved_items` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_follows_following_id` ON `follows` (`following_id`,`status`);--> statement-breakpoint
CREATE INDEX `ix_notifications_user_inbox` ON `notifications` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_notifications_user_unread` ON `notifications` (`user_id`,`read_at`);--> statement-breakpoint
CREATE INDEX `ix_notifications_type` ON `notifications` (`type`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_device_tokens_user_id` ON `device_tokens` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_reports_status_created` ON `reports` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_reports_entity` ON `reports` (`entity_type`,`entity_id`);--> statement-breakpoint
ALTER TABLE `track_events` ADD `event_date` date;--> statement-breakpoint
UPDATE `track_events` SET `event_date` = DATE(`created_at`) WHERE `event_date` IS NULL;--> statement-breakpoint
ALTER TABLE `track_events` MODIFY `event_date` date NOT NULL;--> statement-breakpoint
CREATE INDEX `ix_track_events_event_date` ON `track_events` (`event_date`,`event_type`);--> statement-breakpoint
CREATE INDEX `ix_search_events_user_id` ON `search_events` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_search_events_term` ON `search_events` (`term`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_search_events_created_at` ON `search_events` (`created_at`);--> statement-breakpoint
CREATE INDEX `ix_audit_logs_actor_user_id` ON `audit_logs` (`actor_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_audit_logs_category_created` ON `audit_logs` (`category`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_audit_logs_entity` ON `audit_logs` (`entity_type`,`entity_id`);--> statement-breakpoint
CREATE INDEX `ix_audit_logs_created_at` ON `audit_logs` (`created_at`);
