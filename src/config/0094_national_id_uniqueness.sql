-- Cross-domain national ID uniqueness for verified suppliers / service providers.
-- Soft uniqueness is enforced in app logic (same user may reuse across own profiles;
-- rejected / soft-deleted rows do not block). Indexes speed lookups.

ALTER TABLE `supplier_trust_verifications`
  ADD INDEX `ix_stv_national_id` (`national_id`);
--> statement-breakpoint
ALTER TABLE `service_profiles`
  ADD COLUMN `national_id` VARCHAR(10) NULL AFTER `trust_level`,
  ADD INDEX `ix_service_profiles_national_id` (`national_id`);
