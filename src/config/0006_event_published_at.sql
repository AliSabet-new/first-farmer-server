ALTER TABLE `events` ADD `published_at` timestamp(3);--> statement-breakpoint
UPDATE `events` SET `published_at` = COALESCE(`created_at`, CURRENT_TIMESTAMP(3)) WHERE `published_at` IS NULL;--> statement-breakpoint
CREATE INDEX `ix_events_published_at` ON `events` (`published_at`);
