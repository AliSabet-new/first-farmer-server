ALTER TABLE `notifications` ADD `status` enum('UNREAD','READ') NOT NULL DEFAULT 'UNREAD';--> statement-breakpoint
ALTER TABLE `notifications` ADD `message` text;--> statement-breakpoint
ALTER TABLE `notifications` ADD `action_url` varchar(500);--> statement-breakpoint
ALTER TABLE `notifications` ADD `metadata` json;--> statement-breakpoint
ALTER TABLE `notifications` ADD `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);--> statement-breakpoint
UPDATE `notifications` SET `message` = `body` WHERE `message` IS NULL;--> statement-breakpoint
UPDATE `notifications` SET `metadata` = `data` WHERE `metadata` IS NULL AND `data` IS NOT NULL;--> statement-breakpoint
UPDATE `notifications` SET `status` = 'READ' WHERE `read_at` IS NOT NULL;--> statement-breakpoint
ALTER TABLE `notifications` MODIFY `message` text NOT NULL;--> statement-breakpoint
ALTER TABLE `notifications` MODIFY `user_id` bigint unsigned NULL;--> statement-breakpoint
ALTER TABLE `notifications` MODIFY `type` enum('ORDER','ORDER_STATUS','PAYMENT','VENDOR_APPROVAL','PRODUCT_APPROVAL','LISTING_APPROVAL','COMMENT_APPROVAL','RATING','SYSTEM','PROMOTION','MESSAGE') NOT NULL;--> statement-breakpoint
ALTER TABLE `notifications` DROP COLUMN `body`;--> statement-breakpoint
ALTER TABLE `notifications` DROP COLUMN `data`;--> statement-breakpoint
DROP INDEX `ix_notifications_user_inbox` ON `notifications`;--> statement-breakpoint
DROP INDEX `ix_notifications_user_unread` ON `notifications`;--> statement-breakpoint
CREATE INDEX `ix_notifications_user_id` ON `notifications` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_notifications_user_status_created` ON `notifications` (`user_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_notifications_status_created` ON `notifications` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_notifications_deleted_at` ON `notifications` (`deleted_at`);
