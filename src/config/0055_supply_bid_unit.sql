ALTER TABLE `product_supply_bids`
  ADD COLUMN `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NULL AFTER `price`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_bids`
  ADD COLUMN `unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NULL AFTER `price`;
