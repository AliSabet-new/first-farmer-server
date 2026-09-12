ALTER TABLE `market_price_snapshots`
  ADD COLUMN `change_percent` decimal(8,2) NULL AFTER `reference_price`;
