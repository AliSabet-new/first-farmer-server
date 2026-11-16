ALTER TABLE `greenhouse_inventory_items`
  ADD COLUMN `supply_mode` enum('STOCK','SEED_TO_SEEDLING') NOT NULL DEFAULT 'STOCK' AFTER `plant_kind`;
