-- Add liter as a price/quantity unit (inputs listings, supply requests, bids).
ALTER TABLE `price_commodities`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NOT NULL DEFAULT 'KG';--> statement-breakpoint
ALTER TABLE `product_business_profiles`
  MODIFY COLUMN `capacity_unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `inputs_business_profiles`
  MODIFY COLUMN `capacity_unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `product_supplier_listings`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NOT NULL DEFAULT 'TON',
  MODIFY COLUMN `price_unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL,
  MODIFY COLUMN `min_order_unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL,
  MODIFY COLUMN `capacity_unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `inputs_supplier_listings`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NOT NULL DEFAULT 'KG',
  MODIFY COLUMN `price_unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL,
  MODIFY COLUMN `min_order_unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL,
  MODIFY COLUMN `capacity_unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `product_supply_bids`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `inputs_supply_bids`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  MODIFY COLUMN `unit` enum('KG','TON','LITER','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;
