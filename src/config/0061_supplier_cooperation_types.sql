ALTER TABLE `product_business_profiles`
  ADD COLUMN `cooperation_types` json NOT NULL DEFAULT ('[]') AFTER `transaction_types`;
--> statement-breakpoint
ALTER TABLE `inputs_business_profiles`
  ADD COLUMN `cooperation_types` json NOT NULL DEFAULT ('[]') AFTER `transaction_types`;
--> statement-breakpoint
