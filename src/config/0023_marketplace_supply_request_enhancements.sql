ALTER TABLE `marketplace_requests`
  MODIFY COLUMN `unit` ENUM('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NULL DEFAULT 'TON';
--> statement-breakpoint
ALTER TABLE `marketplace_orders`
  MODIFY COLUMN `unit` ENUM('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NULL;
--> statement-breakpoint
ALTER TABLE `marketplace_requests`
  ADD COLUMN `product_type` VARCHAR(255) NULL AFTER `title`,
  ADD COLUMN `reference_image_path` VARCHAR(512) NULL AFTER `description`,
  ADD COLUMN `delivery_mode` ENUM('FLEXIBLE','URGENT','WITHIN_WEEK','WITHIN_MONTH','EXACT_DATE') NOT NULL DEFAULT 'FLEXIBLE' AFTER `city_id`,
  ADD COLUMN `price_preference` ENUM('HAS_PRICE','NEGOTIABLE','AWAITING_SUPPLIER') NOT NULL DEFAULT 'AWAITING_SUPPLIER' AFTER `delivery_mode`,
  ADD COLUMN `budget_price` DECIMAL(15,2) NULL AFTER `price_preference`,
  ADD COLUMN `target_supplier_roles` JSON NULL AFTER `budget_price`,
  ADD COLUMN `expires_at` TIMESTAMP(3) NULL AFTER `deadline_at`;
