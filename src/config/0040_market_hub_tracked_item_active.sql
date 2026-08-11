ALTER TABLE `market_hub_tracked_items`
  ADD COLUMN `is_active` boolean NOT NULL DEFAULT true AFTER `is_featured`;
