CREATE TABLE `equipment_service_orders` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`request_id` bigint unsigned NOT NULL,
	`quote_id` bigint unsigned NOT NULL,
	`business_id` bigint unsigned NOT NULL,
	`requester_user_id` bigint unsigned NOT NULL,
	`provider_user_id` bigint unsigned NOT NULL,
	`agreed_price` decimal(15,2) NOT NULL,
	`status` enum('PENDING','CONFIRMED','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING',
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `equipment_service_orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_eso_request` UNIQUE(`request_id`),
	CONSTRAINT `uk_eso_quote` UNIQUE(`quote_id`)
);
--> statement-breakpoint
CREATE INDEX `ix_eso_business` ON `equipment_service_orders` (`business_id`,`status`);
--> statement-breakpoint
CREATE INDEX `ix_eso_requester` ON `equipment_service_orders` (`requester_user_id`,`status`);
--> statement-breakpoint
CREATE INDEX `ix_eso_provider` ON `equipment_service_orders` (`provider_user_id`,`status`);
--> statement-breakpoint
ALTER TABLE `equipment_service_orders` ADD CONSTRAINT `fk_eso_request` FOREIGN KEY (`request_id`) REFERENCES `equipment_service_requests`(`id`) ON DELETE restrict ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `equipment_service_orders` ADD CONSTRAINT `fk_eso_quote` FOREIGN KEY (`quote_id`) REFERENCES `equipment_service_quotes`(`id`) ON DELETE restrict ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `equipment_service_orders` ADD CONSTRAINT `fk_eso_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`) ON DELETE restrict ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `equipment_service_orders` ADD CONSTRAINT `equipment_service_orders_requester_user_id_users_id_fk` FOREIGN KEY (`requester_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `equipment_service_orders` ADD CONSTRAINT `equipment_service_orders_provider_user_id_users_id_fk` FOREIGN KEY (`provider_user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE cascade;
