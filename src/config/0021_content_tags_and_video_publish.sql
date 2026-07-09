ALTER TABLE `articles` ADD COLUMN `kind` enum('NEWS','ARTICLE') NOT NULL DEFAULT 'ARTICLE' AFTER `category_id`;--> statement-breakpoint
CREATE INDEX `ix_articles_kind_feed` ON `articles` (`kind`,`published_at`);--> statement-breakpoint
ALTER TABLE `tags` ADD COLUMN `scope` enum('CONTENT') NOT NULL DEFAULT 'CONTENT' AFTER `slug`;--> statement-breakpoint
ALTER TABLE `tags` DROP INDEX `uk_tags_slug`;--> statement-breakpoint
CREATE UNIQUE INDEX `uk_tags_slug_scope` ON `tags` (`slug`,`scope`);--> statement-breakpoint
CREATE INDEX `ix_tags_scope_name` ON `tags` (`scope`,`name`);--> statement-breakpoint
CREATE INDEX `ix_article_tags_tag_id` ON `article_tags` (`tag_id`);--> statement-breakpoint
ALTER TABLE `videos` ADD COLUMN `description` text AFTER `title`;--> statement-breakpoint
ALTER TABLE `videos` ADD COLUMN `published_at` timestamp(3) NULL AFTER `size_bytes`;--> statement-breakpoint
ALTER TABLE `videos` ADD COLUMN `view_count` int unsigned NOT NULL DEFAULT 0 AFTER `published_at`;--> statement-breakpoint
CREATE INDEX `ix_videos_public_feed` ON `videos` (`status`,`published_at`,`deleted_at`);--> statement-breakpoint
CREATE TABLE `video_tags` (
	`video_id` bigint unsigned NOT NULL,
	`tag_id` bigint unsigned NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `pk_video_tags` PRIMARY KEY(`video_id`,`tag_id`)
);--> statement-breakpoint
ALTER TABLE `video_tags` ADD CONSTRAINT `video_tags_video_id_videos_id_fk` FOREIGN KEY (`video_id`) REFERENCES `videos`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `video_tags` ADD CONSTRAINT `video_tags_tag_id_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `tags`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_video_tags_tag_id` ON `video_tags` (`tag_id`);--> statement-breakpoint
UPDATE `videos` SET `published_at` = `created_at` WHERE `status` = 'ready' AND `entity_type` = 'NONE' AND `published_at` IS NULL;--> statement-breakpoint
UPDATE `articles` SET `kind` = 'NEWS' WHERE `category_id` IS NULL;
