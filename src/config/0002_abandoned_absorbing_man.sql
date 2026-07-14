CREATE INDEX `ix_business_profiles_owner` ON `business_profiles` (`owner_user_id`);--> statement-breakpoint
ALTER TABLE `business_profiles` DROP INDEX `uk_business_profiles_owner`;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD `business_id` bigint unsigned;--> statement-breakpoint
CREATE INDEX `ix_opr_business_id` ON `owner_product_registrations` (`business_id`);--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD CONSTRAINT `fk_opr_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE set null ON UPDATE cascade;
