-- Store which goods supplier stack was reported (PRODUCT / INPUTS / EQUIPMENT).
ALTER TABLE `reports`
  ADD COLUMN `entity_kind` varchar(32) NULL AFTER `entity_id`;
--> statement-breakpoint
-- Existing equipment-supplier report filed before entity_kind existed.
UPDATE `reports`
SET `entity_kind` = 'EQUIPMENT'
WHERE `id` = 3 AND `entity_type` = 'BUSINESS' AND `entity_kind` IS NULL;
