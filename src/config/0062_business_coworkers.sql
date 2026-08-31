CREATE TABLE IF NOT EXISTS `business_coworkers` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`business_id` bigint unsigned NOT NULL,
	`name` varchar(200) NOT NULL,
	`phone` varchar(20),
	`specialty` varchar(500),
	`description` text,
	`avatar_path` varchar(512),
	`display_order` smallint unsigned NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT (now(3)),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `business_coworkers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `business_coworkers` ADD CONSTRAINT `business_coworkers_business_id_business_profiles_id_fk` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
CREATE INDEX `ix_business_coworkers_business` ON `business_coworkers` (`business_id`,`display_order`);
