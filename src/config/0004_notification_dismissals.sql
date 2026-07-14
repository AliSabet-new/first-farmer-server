CREATE TABLE IF NOT EXISTS `notification_dismissals` (
	`user_id` bigint unsigned NOT NULL,
	`notification_id` bigint unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_notification_dismissals` PRIMARY KEY(`user_id`,`notification_id`)
);--> statement-breakpoint
ALTER TABLE `notification_dismissals` ADD CONSTRAINT `notification_dismissals_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `notification_dismissals` ADD CONSTRAINT `notification_dismissals_notification_id_notifications_id_fk` FOREIGN KEY (`notification_id`) REFERENCES `notifications`(`id`) ON DELETE cascade ON UPDATE cascade;
