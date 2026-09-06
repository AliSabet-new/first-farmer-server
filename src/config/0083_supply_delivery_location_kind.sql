-- Buyer must pick a delivery city (search-select); persist province from that city.
-- Bids declare how goods will be fulfilled (delivery kind).

UPDATE `product_supply_requests` r
  INNER JOIN `cities` c ON c.id = r.city_id
  SET r.province_id = c.province_id
  WHERE r.city_id IS NOT NULL AND r.province_id IS NULL;
--> statement-breakpoint
UPDATE `inputs_supply_requests` r
  INNER JOIN `cities` c ON c.id = r.city_id
  SET r.province_id = c.province_id
  WHERE r.city_id IS NOT NULL AND r.province_id IS NULL;
--> statement-breakpoint
UPDATE `equipment_supply_requests` r
  INNER JOIN `cities` c ON c.id = r.city_id
  SET r.province_id = c.province_id
  WHERE r.city_id IS NOT NULL AND r.province_id IS NULL;
--> statement-breakpoint

ALTER TABLE `product_supply_bids`
  ADD COLUMN `delivery_kind` enum(
    'SELLER_DELIVERS',
    'BUYER_PICKUP',
    'FREIGHT',
    'TERMINAL',
    'WAREHOUSE',
    'COURIER',
    'NEGOTIABLE'
  ) NOT NULL DEFAULT 'NEGOTIABLE' AFTER `delivery_days`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_bids`
  ADD COLUMN `delivery_kind` enum(
    'SELLER_DELIVERS',
    'BUYER_PICKUP',
    'FREIGHT',
    'TERMINAL',
    'WAREHOUSE',
    'COURIER',
    'NEGOTIABLE'
  ) NOT NULL DEFAULT 'NEGOTIABLE' AFTER `delivery_days`;
--> statement-breakpoint
ALTER TABLE `equipment_supply_bids`
  ADD COLUMN `delivery_kind` enum(
    'SELLER_DELIVERS',
    'BUYER_PICKUP',
    'FREIGHT',
    'TERMINAL',
    'WAREHOUSE',
    'COURIER',
    'NEGOTIABLE'
  ) NOT NULL DEFAULT 'NEGOTIABLE' AFTER `delivery_days`;
