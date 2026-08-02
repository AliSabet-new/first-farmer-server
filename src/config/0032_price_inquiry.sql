ALTER TABLE `marketplace_requests`
  MODIFY COLUMN `kind` ENUM('PRODUCT', 'PRICE_INQUIRY') NOT NULL DEFAULT 'PRODUCT';
--> statement-breakpoint
ALTER TABLE `marketplace_requests`
  ADD COLUMN `supplier_product_id` bigint unsigned NULL AFTER `catalog_product_id`,
  ADD COLUMN `requester_unread` boolean NOT NULL DEFAULT false AFTER `approval_status`,
  ADD COLUMN `supplier_unread` boolean NOT NULL DEFAULT false AFTER `requester_unread`;
--> statement-breakpoint
ALTER TABLE `marketplace_requests`
  ADD CONSTRAINT `fk_mkt_req_supplier_product`
  FOREIGN KEY (`supplier_product_id`) REFERENCES `supplier_products`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
--> statement-breakpoint
CREATE INDEX `ix_mkt_req_supplier_product` ON `marketplace_requests` (`supplier_product_id`);
--> statement-breakpoint
CREATE INDEX `ix_mkt_req_kind_requester_unread` ON `marketplace_requests` (`kind`, `requester_user_id`, `requester_unread`);
