ALTER TABLE `supplier_products`
  ADD COLUMN `price_unit` ENUM('KG', 'TON', 'UNIT', 'BOX', 'BUNCH', 'BASKET', 'CARTON') NULL AFTER `base_price`,
  ADD COLUMN `min_order_unit` ENUM('KG', 'TON', 'UNIT', 'BOX', 'BUNCH', 'BASKET', 'CARTON') NULL AFTER `min_order_qty`;--> statement-breakpoint
UPDATE `supplier_products`
  SET `price_unit` = `unit`,
      `min_order_unit` = `unit`
  WHERE `price_unit` IS NULL OR `min_order_unit` IS NULL;
