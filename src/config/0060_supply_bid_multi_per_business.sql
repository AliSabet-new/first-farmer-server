-- Allow more than one bid per business on the same request (partial fills / re-bids).
-- Application still keeps at most one PENDING bid per business+request.
-- Add covering indexes first so FKs on request_id can leave the unique keys.

ALTER TABLE `product_supply_bids` ADD INDEX `ix_psb_request_business` (`request_id`, `business_id`);
--> statement-breakpoint
ALTER TABLE `product_supply_bids` DROP INDEX `uk_psb_request_business`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_bids` ADD INDEX `ix_isb_request_business` (`request_id`, `business_id`);
--> statement-breakpoint
ALTER TABLE `inputs_supply_bids` DROP INDEX `uk_isb_request_business`;
