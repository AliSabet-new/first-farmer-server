ALTER TABLE `events` ADD `executor` varchar(255);--> statement-breakpoint
ALTER TABLE `events` ADD `sponsor` varchar(255);--> statement-breakpoint
ALTER TABLE `events` ADD `category` varchar(100);--> statement-breakpoint
CREATE INDEX `ix_events_upcoming_feed` ON `events` (`starts_at`,`deleted_at`);--> statement-breakpoint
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
ALTER TABLE `event_media` ADD CONSTRAINT `event_media_event_id_events_id_fk` FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_event_media_event_sort` ON `event_media` (`event_id`,`sort_order`);
