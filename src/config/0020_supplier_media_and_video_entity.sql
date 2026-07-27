-- Gallery on supplier applications + expand video entity types for apply/business.
ALTER TABLE `supplier_applications`
  ADD COLUMN `gallery_paths` json DEFAULT ('[]') AFTER `cover_path`;--> statement-breakpoint

ALTER TABLE `videos`
  MODIFY COLUMN `entity_type` ENUM('NONE','CLASSIFIED','OWNER_PRODUCT','SUPPLIER_APPLICATION','BUSINESS') NOT NULL DEFAULT 'NONE';
