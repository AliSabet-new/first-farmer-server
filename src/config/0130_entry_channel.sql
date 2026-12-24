ALTER TABLE `users`
  ADD COLUMN `last_entry_channel` enum('app','web','unknown') NOT NULL DEFAULT 'unknown' AFTER `sms_notifications_enabled`,
  ADD COLUMN `last_entry_path` varchar(500) NULL AFTER `last_entry_channel`,
  ADD COLUMN `last_entry_at` timestamp(3) NULL AFTER `last_entry_path`;
--> statement-breakpoint
CREATE INDEX `ix_users_last_entry_channel` ON `users` (`last_entry_channel`);
--> statement-breakpoint
ALTER TABLE `anonymous_sessions`
  ADD COLUMN `entry_channel` enum('app','web','unknown') NOT NULL DEFAULT 'unknown' AFTER `platform`,
  ADD COLUMN `entry_path` varchar(500) NULL AFTER `entry_channel`;
--> statement-breakpoint
CREATE INDEX `ix_anonymous_sessions_entry_channel` ON `anonymous_sessions` (`entry_channel`);
