-- Public contract references for supply orders.
-- Backfilled from bid_id so values are deterministic and unique per stack.

ALTER TABLE `product_supply_orders`
  ADD COLUMN `contract_ref` varchar(24) NULL AFTER `id`;
--> statement-breakpoint
UPDATE `product_supply_orders`
SET `contract_ref` = CONCAT('CT-PD-', LPAD(UPPER(CONV(`bid_id`, 10, 36)), 6, '0'))
WHERE `contract_ref` IS NULL OR `contract_ref` = '';
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  MODIFY `contract_ref` varchar(24) NOT NULL;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD UNIQUE KEY `uk_pso_contract_ref` (`contract_ref`);
--> statement-breakpoint

ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `contract_ref` varchar(24) NULL AFTER `id`;
--> statement-breakpoint
UPDATE `inputs_supply_orders`
SET `contract_ref` = CONCAT('CT-IN-', LPAD(UPPER(CONV(`bid_id`, 10, 36)), 6, '0'))
WHERE `contract_ref` IS NULL OR `contract_ref` = '';
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  MODIFY `contract_ref` varchar(24) NOT NULL;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD UNIQUE KEY `uk_iso_contract_ref` (`contract_ref`);
