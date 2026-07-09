ALTER TABLE `users`
  ADD COLUMN `is_banned` boolean NOT NULL DEFAULT false,
  ADD COLUMN `ban_reason` text,
  ADD COLUMN `ban_expiry` timestamp(3) NULL,
  ADD COLUMN `banned_at` timestamp(3) NULL;

