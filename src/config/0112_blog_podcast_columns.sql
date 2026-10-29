-- Blog / podcast episode fields + podcast_groups.
-- Code already selects these columns; production must apply this before blog feeds work.

CREATE TABLE IF NOT EXISTS `podcast_groups` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `description` text,
  `cover_image_path` varchar(512),
  `sort_order` int NOT NULL DEFAULT 0,
  `is_active` boolean NOT NULL DEFAULT true,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_podcast_groups_slug` (`slug`),
  KEY `ix_podcast_groups_active_sort` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `audio_path` varchar(512) NULL AFTER `cover_image_path`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `video_public_id` varchar(64) NULL AFTER `audio_path`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `duration_seconds` int unsigned NULL AFTER `video_public_id`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `episode_number` int unsigned NULL AFTER `duration_seconds`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `podcast_group_id` int unsigned NULL AFTER `episode_number`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `previous_episode_id` bigint unsigned NULL AFTER `podcast_group_id`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `next_episode_id` bigint unsigned NULL AFTER `previous_episode_id`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `host_name` varchar(255) NULL AFTER `next_episode_id`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `guest_name` varchar(255) NULL AFTER `host_name`;
--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN `guest_title` varchar(512) NULL AFTER `guest_name`;
--> statement-breakpoint
CREATE INDEX `ix_articles_podcast_group` ON `articles` (`podcast_group_id`);
--> statement-breakpoint
ALTER TABLE `articles`
  ADD CONSTRAINT `articles_podcast_group_id_podcast_groups_id_fk`
  FOREIGN KEY (`podcast_group_id`) REFERENCES `podcast_groups` (`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
