ALTER TABLE `owner_product_registrations`
  ADD COLUMN `harvest_window_days` tinyint unsigned NULL AFTER `pre_sale_days`;
