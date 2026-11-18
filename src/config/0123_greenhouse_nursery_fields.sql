-- Greenhouse nursery extras: lot container/min-order/substrate + specialty order notes.
ALTER TABLE `greenhouse_inventory_items`
  ADD COLUMN `container_label` VARCHAR(80) NULL AFTER `cells_per_tray`,
  ADD COLUMN `min_order_qty` DECIMAL(15, 2) NULL AFTER `container_label`,
  ADD COLUMN `substrate` VARCHAR(32) NULL AFTER `min_order_qty`;
