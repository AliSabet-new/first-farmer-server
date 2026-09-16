-- Admin deactivate reason shown on owner profile (cleared on reactivate).
ALTER TABLE `business_profiles`
  ADD COLUMN `status_reason` text NULL AFTER `status`;
--> statement-breakpoint
ALTER TABLE `service_profiles`
  ADD COLUMN `status_reason` text NULL AFTER `status`;
