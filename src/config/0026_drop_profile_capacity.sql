ALTER TABLE `supplier_applications`
	DROP COLUMN `capacity_notes`,
	DROP COLUMN `capacity_amount`,
	DROP COLUMN `capacity_unit`,
	DROP COLUMN `capacity_period`;
--> statement-breakpoint
ALTER TABLE `business_profiles`
	DROP COLUMN `capacity_notes`;
--> statement-breakpoint
ALTER TABLE `business_supplier_profiles`
	DROP COLUMN `capacity_notes`,
	DROP COLUMN `capacity_amount`,
	DROP COLUMN `capacity_unit`,
	DROP COLUMN `capacity_period`;
