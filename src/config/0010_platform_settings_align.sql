ALTER TABLE `platform_settings` ADD `updated_by` bigint unsigned;--> statement-breakpoint
ALTER TABLE `platform_settings` ADD CONSTRAINT `platform_settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_platform_settings_updated_by` ON `platform_settings` (`updated_by`);
