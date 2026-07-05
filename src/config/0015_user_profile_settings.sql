ALTER TABLE `users` ADD `response_status` enum('AVAILABLE','BUSY') NOT NULL DEFAULT 'AVAILABLE';--> statement-breakpoint
ALTER TABLE `users` ADD `sms_notifications_enabled` boolean NOT NULL DEFAULT true;
