ALTER TABLE `product_supplier_listings`
  ADD COLUMN `availability_status` enum('READY','INQUIRY','LIMITED') NOT NULL DEFAULT 'READY' AFTER `status`;

--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `availability_status` enum('READY','INQUIRY','LIMITED') NOT NULL DEFAULT 'READY' AFTER `status`;

--> statement-breakpoint

ALTER TABLE `equipment_supplier_listings`
  ADD COLUMN `availability_status` enum('READY','INQUIRY','LIMITED') NOT NULL DEFAULT 'READY' AFTER `status`;
