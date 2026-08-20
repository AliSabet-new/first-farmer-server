ALTER TABLE `product_business_profiles`
  ADD COLUMN `transaction_types` json NOT NULL DEFAULT ('[]') AFTER `activity_categories`,
  ADD COLUMN `payment_terms` json NOT NULL DEFAULT ('[]') AFTER `transaction_types`;
--> statement-breakpoint
