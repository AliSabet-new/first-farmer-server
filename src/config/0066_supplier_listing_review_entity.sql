ALTER TABLE `listing_reviews`
  MODIFY COLUMN `entity_type` ENUM(
    'CLASSIFIED',
    'OWNER_PRODUCT',
    'PRODUCT_SUPPLIER_LISTING',
    'INPUTS_SUPPLIER_LISTING'
  ) NOT NULL;
--> statement-breakpoint
ALTER TABLE `listing_equipment_profiles`
  MODIFY COLUMN `entity_type` ENUM(
    'CLASSIFIED',
    'OWNER_PRODUCT',
    'PRODUCT_SUPPLIER_LISTING',
    'INPUTS_SUPPLIER_LISTING'
  ) NOT NULL;
