ALTER TABLE `product_supplier_listings`
  ADD COLUMN `variety` varchar(120);
--> statement-breakpoint

ALTER TABLE `product_supplier_listings`
  ADD COLUMN `grade` varchar(80);
--> statement-breakpoint

ALTER TABLE `product_supplier_listings`
  ADD COLUMN `origin_region` varchar(160);
--> statement-breakpoint

ALTER TABLE `product_supplier_listings`
  ADD COLUMN `moisture_notes` text;
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  MODIFY `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NOT NULL DEFAULT 'KG';
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `activity_category` enum('FERTILIZER','SEED','CROP_PROTECTION','IRRIGATION','GREENHOUSE','MACHINERY','TOOLS','SPARE_PARTS') NOT NULL DEFAULT 'FERTILIZER';
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `brand` varchar(120);
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `origin_type` enum('DOMESTIC','IMPORT');
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `item_condition` enum('NEW','USED');
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `pack_size` varchar(80);
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `specs` json NULL;
--> statement-breakpoint

UPDATE `inputs_supplier_listings`
SET `specs` = '{}'
WHERE `specs` IS NULL;
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  MODIFY `specs` json NOT NULL;
--> statement-breakpoint

ALTER TABLE `inputs_supplier_listings`
  ADD KEY `ix_inputs_listings_activity` (`activity_category`,`status`,`deleted_at`);
