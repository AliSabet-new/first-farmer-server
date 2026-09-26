-- Supplier catalog listings require admin approval before public profile/feed visibility.
ALTER TABLE `product_supplier_listings`
  ADD COLUMN `approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING' AFTER `status`,
  ADD COLUMN `approval_reject_reason` text NULL AFTER `approval_status`;
--> statement-breakpoint
ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING' AFTER `status`,
  ADD COLUMN `approval_reject_reason` text NULL AFTER `approval_status`;
--> statement-breakpoint
ALTER TABLE `equipment_supplier_listings`
  ADD COLUMN `approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING' AFTER `status`,
  ADD COLUMN `approval_reject_reason` text NULL AFTER `approval_status`;
--> statement-breakpoint
-- Existing live catalog rows stay visible.
UPDATE `product_supplier_listings`
  SET `approval_status` = 'APPROVED'
  WHERE `status` = 'ACTIVE' AND `deleted_at` IS NULL;
--> statement-breakpoint
UPDATE `inputs_supplier_listings`
  SET `approval_status` = 'APPROVED'
  WHERE `status` = 'ACTIVE' AND `deleted_at` IS NULL;
--> statement-breakpoint
UPDATE `equipment_supplier_listings`
  SET `approval_status` = 'APPROVED'
  WHERE `status` = 'ACTIVE' AND `deleted_at` IS NULL;
--> statement-breakpoint
ALTER TABLE `product_supplier_listings`
  ALTER COLUMN `status` SET DEFAULT 'INACTIVE';
--> statement-breakpoint
ALTER TABLE `inputs_supplier_listings`
  ALTER COLUMN `status` SET DEFAULT 'INACTIVE';
--> statement-breakpoint
ALTER TABLE `equipment_supplier_listings`
  ALTER COLUMN `status` SET DEFAULT 'INACTIVE';
--> statement-breakpoint
CREATE INDEX `ix_product_supplier_listings_publishable_feed`
  ON `product_supplier_listings` (`status`, `approval_status`, `deleted_at`, `published_at`);
--> statement-breakpoint
CREATE INDEX `ix_inputs_supplier_listings_publishable_feed`
  ON `inputs_supplier_listings` (`status`, `approval_status`, `deleted_at`, `published_at`);
--> statement-breakpoint
CREATE INDEX `ix_equipment_supplier_listings_publishable_feed`
  ON `equipment_supplier_listings` (`status`, `approval_status`, `deleted_at`, `published_at`);
