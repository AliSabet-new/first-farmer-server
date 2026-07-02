ALTER TABLE `owner_product_registrations` ADD `city_id` int unsigned;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD `description` text;--> statement-breakpoint
ALTER TABLE `owner_product_registrations` ADD CONSTRAINT `opr_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_opr_city_id` ON `owner_product_registrations` (`city_id`);--> statement-breakpoint
CREATE TABLE `owner_product_registration_media` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`registration_id` bigint unsigned NOT NULL,
	`file_path` varchar(512) NOT NULL,
	`media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `owner_product_registration_media_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `owner_product_registration_media` ADD CONSTRAINT `oprm_registration_id_opr_id_fk` FOREIGN KEY (`registration_id`) REFERENCES `owner_product_registrations`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_oprm_registration_sort` ON `owner_product_registration_media` (`registration_id`,`sort_order`);
