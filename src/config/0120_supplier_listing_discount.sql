-- Percent discount (0–100) on supplier catalog base_price.

ALTER TABLE `product_supplier_listings`
  ADD COLUMN `discount` decimal(5,2) NULL AFTER `base_price`;
--> statement-breakpoint
ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `discount` decimal(5,2) NULL AFTER `base_price`;
--> statement-breakpoint
ALTER TABLE `equipment_supplier_listings`
  ADD COLUMN `discount` decimal(5,2) NULL AFTER `base_price`;
