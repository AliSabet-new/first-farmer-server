ALTER TABLE `supplier_trust_verifications`
  ADD COLUMN `kind` ENUM('SPECIALTY','IDENTITY','FEATURED') NOT NULL DEFAULT 'IDENTITY' AFTER `status`,
  ADD COLUMN `payload` JSON NULL AFTER `national_id`;
--> statement-breakpoint
UPDATE `supplier_trust_verifications`
SET `target_level` = 3
WHERE `target_level` = 2 AND `kind` = 'IDENTITY';
--> statement-breakpoint
UPDATE `business_profiles`
SET `trust_level` = 3
WHERE `trust_level` = 2;
--> statement-breakpoint
ALTER TABLE `business_supplier_profiles`
  ADD COLUMN `specialty_review_status` ENUM('NONE','PENDING','APPROVED','REJECTED','CHANGES_REQUESTED') NOT NULL DEFAULT 'NONE' AFTER `specialty_completed_at`,
  ADD COLUMN `specialty_reject_reason` TEXT NULL AFTER `specialty_review_status`;
--> statement-breakpoint
UPDATE `business_supplier_profiles` bsp
INNER JOIN `business_profiles` bp ON bp.id = bsp.business_id
SET bsp.specialty_review_status = 'APPROVED'
WHERE bp.trust_level >= 2 AND bsp.specialty_completed_at IS NOT NULL;
