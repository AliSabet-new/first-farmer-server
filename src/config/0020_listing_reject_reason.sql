ALTER TABLE `classified_listings` ADD COLUMN `approval_reject_reason` TEXT NULL AFTER `approval_status`;
ALTER TABLE `owner_product_registrations` ADD COLUMN `approval_reject_reason` TEXT NULL AFTER `approval_status`;
