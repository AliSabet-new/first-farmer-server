ALTER TABLE `owner_product_registrations`
  ADD COLUMN `weight_unit` ENUM('KG','TON','GRAM','PACK','COUNT') NOT NULL DEFAULT 'KG' AFTER `weight`;
