ALTER TABLE `market_hub_tracked_items`
  ADD COLUMN `landing_order` int NOT NULL DEFAULT 0 AFTER `display_order`;
--> statement-breakpoint
UPDATE `market_hub_tracked_items`
SET `landing_order` = `display_order`;
--> statement-breakpoint
CREATE INDEX `ix_market_hub_tracked_items_landing_order`
  ON `market_hub_tracked_items` (`landing_order`);
