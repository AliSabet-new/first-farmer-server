ALTER TABLE `inputs_supplier_listings`
  ADD COLUMN `origin_country` varchar(120) NULL AFTER `origin_type`;

--> statement-breakpoint

ALTER TABLE `equipment_supplier_listings`
  ADD COLUMN `origin_country` varchar(120) NULL AFTER `origin_type`;
