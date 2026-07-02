CREATE TABLE `tickets` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`ticket_number` varchar(30) NOT NULL,
	`user_id` bigint unsigned NOT NULL,
	`assigned_to_id` bigint unsigned,
	`subject` varchar(255) NOT NULL,
	`category` enum('GENERAL','LISTING','ORDER','PAYMENT','TECHNICAL','ACCOUNT') NOT NULL DEFAULT 'GENERAL',
	`priority` enum('LOW','MEDIUM','HIGH','URGENT') NOT NULL DEFAULT 'MEDIUM',
	`status` enum('OPEN','IN_PROGRESS','WAITING_USER','RESOLVED','CLOSED') NOT NULL DEFAULT 'OPEN',
	`related_order_id` bigint unsigned,
	`related_classified_listing_id` bigint unsigned,
	`related_owner_product_id` bigint unsigned,
	`closed_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `tickets_id` PRIMARY KEY(`id`),
	CONSTRAINT `uk_tickets_ticket_number` UNIQUE(`ticket_number`)
);
--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_assigned_to_id_users_id_fk` FOREIGN KEY (`assigned_to_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_related_order_id_orders_id_fk` FOREIGN KEY (`related_order_id`) REFERENCES `orders`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_related_classified_listing_id_cl_id_fk` FOREIGN KEY (`related_classified_listing_id`) REFERENCES `classified_listings`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `tickets` ADD CONSTRAINT `tickets_related_owner_product_id_opr_id_fk` FOREIGN KEY (`related_owner_product_id`) REFERENCES `owner_product_registrations`(`id`) ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_tickets_user_id` ON `tickets` (`user_id`);--> statement-breakpoint
CREATE INDEX `ix_tickets_assigned_to_id` ON `tickets` (`assigned_to_id`);--> statement-breakpoint
CREATE INDEX `ix_tickets_status_priority` ON `tickets` (`status`,`priority`);--> statement-breakpoint
CREATE INDEX `ix_tickets_status_created` ON `tickets` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `ix_tickets_deleted_at` ON `tickets` (`deleted_at`);--> statement-breakpoint
CREATE TABLE `ticket_messages` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`ticket_id` bigint unsigned NOT NULL,
	`sender_id` bigint unsigned NOT NULL,
	`body` text NOT NULL,
	`is_internal` boolean NOT NULL DEFAULT false,
	`attachments` json,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `ticket_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `ticket_messages` ADD CONSTRAINT `ticket_messages_ticket_id_tickets_id_fk` FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `ticket_messages` ADD CONSTRAINT `ticket_messages_sender_id_users_id_fk` FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX `ix_ticket_messages_ticket_id` ON `ticket_messages` (`ticket_id`);--> statement-breakpoint
CREATE INDEX `ix_ticket_messages_sender_id` ON `ticket_messages` (`sender_id`);--> statement-breakpoint
CREATE INDEX `ix_ticket_messages_ticket_created` ON `ticket_messages` (`ticket_id`,`created_at`);
