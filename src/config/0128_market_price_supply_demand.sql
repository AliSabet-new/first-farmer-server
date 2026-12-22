ALTER TABLE `market_price_snapshots`
  ADD COLUMN `is_supply_demand` boolean NOT NULL DEFAULT false AFTER `change_percent`;
