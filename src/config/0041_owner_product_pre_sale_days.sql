ALTER TABLE `owner_product_registrations`
  ADD COLUMN `pre_sale_days` tinyint unsigned NULL DEFAULT 15 AFTER `process_status`;
