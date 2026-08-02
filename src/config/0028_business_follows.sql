CREATE TABLE `business_follows` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`follower_id` bigint unsigned NOT NULL,
	`business_id` bigint unsigned NOT NULL,
	`status` enum('PENDING','FOLLOWING','UNFOLLOWED') NOT NULL DEFAULT 'FOLLOWING',
	`created_at` timestamp(3) NOT NULL DEFAULT (now(3)),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	CONSTRAINT `business_follows_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_business_follows_follower_business` UNIQUE(`follower_id`,`business_id`)
);
--> statement-breakpoint
ALTER TABLE `business_follows` ADD CONSTRAINT `business_follows_follower_id_users_id_fk` FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `business_follows` ADD CONSTRAINT `business_follows_business_id_business_profiles_id_fk` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
CREATE INDEX `ix_business_follows_business` ON `business_follows` (`business_id`,`status`);
--> statement-breakpoint
CREATE INDEX `ix_business_follows_follower` ON `business_follows` (`follower_id`,`status`);
