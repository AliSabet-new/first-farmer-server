CREATE TABLE `listing_reviews` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`entity_type` enum('CLASSIFIED','OWNER_PRODUCT') NOT NULL,
	`entity_id` bigint unsigned NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`score` tinyint unsigned,
	`body` text NOT NULL,
	`reply_to_id` bigint unsigned,
	`approval_status` enum('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'APPROVED',
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `listing_reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `ix_listing_reviews_entity` ON `listing_reviews` (`entity_type`,`entity_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_listing_reviews_user_id` ON `listing_reviews` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_listing_reviews_reply_to` ON `listing_reviews` (`reply_to_id`);--> statement-breakpoint
ALTER TABLE `listing_reviews` ADD CONSTRAINT `listing_reviews_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;
