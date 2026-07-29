ALTER TABLE `marketplace_requests`
  ADD COLUMN `approval_status` ENUM('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING' AFTER `status`;
--> statement-breakpoint
UPDATE `marketplace_requests`
  SET `approval_status` = 'APPROVED'
  WHERE `deleted_at` IS NULL;
--> statement-breakpoint
CREATE INDEX `ix_mkt_req_approval_status` ON `marketplace_requests` (`approval_status`, `status`, `created_at`);
--> statement-breakpoint
ALTER TABLE `marketplace_orders` DROP FOREIGN KEY `fk_mkt_ord_request`;
--> statement-breakpoint
ALTER TABLE `marketplace_orders` DROP INDEX `uk_mkt_orders_request`;
--> statement-breakpoint
CREATE INDEX `ix_mkt_orders_request` ON `marketplace_orders` (`request_id`);
--> statement-breakpoint
ALTER TABLE `marketplace_orders`
  ADD CONSTRAINT `fk_mkt_ord_request`
  FOREIGN KEY (`request_id`) REFERENCES `marketplace_requests`(`id`)
  ON DELETE RESTRICT ON UPDATE CASCADE;
