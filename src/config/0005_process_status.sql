ALTER TABLE `owner_product_registrations` ADD `process_status` enum('BEFORE_HARVEST','READY_TO_HARVEST','PRE_SALE','HARVESTING','HARVESTED');--> statement-breakpoint
CREATE INDEX `ix_opr_process_status` ON `owner_product_registrations` (`process_status`,`harvested_at`);
