ALTER TABLE `supplier_applications`
  MODIFY COLUMN `status` ENUM('PENDING','APPROVED','REJECTED','CHANGES_REQUESTED') NOT NULL DEFAULT 'PENDING';
--> statement-breakpoint
ALTER TABLE `supplier_applications`
  ADD COLUMN `supplier_roles` JSON NULL AFTER `interest_tags`,
  ADD COLUMN `activity_scopes` JSON NULL AFTER `supplier_roles`,
  ADD COLUMN `capacity_amount` DECIMAL(14,2) NULL AFTER `capacity_notes`,
  ADD COLUMN `capacity_unit` ENUM('KG','TON') NULL AFTER `capacity_amount`,
  ADD COLUMN `capacity_period` ENUM('DAY','WEEK','MONTH','YEAR') NULL AFTER `capacity_unit`,
  ADD COLUMN `coverage_province_ids` JSON NULL AFTER `coverage_notes`,
  ADD COLUMN `coverage_nationwide` TINYINT(1) NOT NULL DEFAULT 0 AFTER `coverage_province_ids`,
  ADD COLUMN `coverage_export` TINYINT(1) NOT NULL DEFAULT 0 AFTER `coverage_nationwide`,
  ADD COLUMN `whatsapp_phone` VARCHAR(20) NULL AFTER `telegram_url`,
  ADD COLUMN `logo_path` VARCHAR(512) NULL AFTER `documents`,
  ADD COLUMN `cover_path` VARCHAR(512) NULL AFTER `logo_path`,
  ADD COLUMN `terms_accepted_at` TIMESTAMP(3) NULL AFTER `cover_path`;
--> statement-breakpoint
ALTER TABLE `business_profiles`
  ADD COLUMN `whatsapp_phone` VARCHAR(20) NULL AFTER `telegram_url`,
  ADD COLUMN `cover_path` VARCHAR(512) NULL AFTER `logo_path`;
--> statement-breakpoint
ALTER TABLE `business_supplier_profiles`
  ADD COLUMN `supplier_roles` JSON NULL AFTER `years_of_experience`,
  ADD COLUMN `activity_scopes` JSON NULL AFTER `supplier_roles`,
  ADD COLUMN `capacity_amount` DECIMAL(14,2) NULL AFTER `capacity_notes`,
  ADD COLUMN `capacity_unit` ENUM('KG','TON') NULL AFTER `capacity_amount`,
  ADD COLUMN `capacity_period` ENUM('DAY','WEEK','MONTH','YEAR') NULL AFTER `capacity_unit`,
  ADD COLUMN `coverage_province_ids` JSON NULL AFTER `coverage_notes`,
  ADD COLUMN `coverage_nationwide` TINYINT(1) NOT NULL DEFAULT 0 AFTER `coverage_province_ids`,
  ADD COLUMN `coverage_export` TINYINT(1) NOT NULL DEFAULT 0 AFTER `coverage_nationwide`,
  ADD COLUMN `whatsapp_phone` VARCHAR(20) NULL AFTER `coverage_export`,
  ADD COLUMN `specialty_profile` JSON NULL AFTER `whatsapp_phone`,
  ADD COLUMN `specialty_documents` JSON NULL AFTER `specialty_profile`,
  ADD COLUMN `specialty_completed_at` TIMESTAMP(3) NULL AFTER `specialty_documents`;
