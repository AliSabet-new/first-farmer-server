-- Storefront reviews on business_profiles reuse listing_reviews.
-- entity_id = business_profiles.id when entity_type = BUSINESS.

ALTER TABLE `listing_reviews`
  MODIFY `entity_type` enum(
    'CLASSIFIED',
    'OWNER_PRODUCT',
    'PRODUCT_SUPPLIER_LISTING',
    'INPUTS_SUPPLIER_LISTING',
    'EQUIPMENT_SUPPLIER_LISTING',
    'SERVICE_PROFILE',
    'BUSINESS'
  ) NOT NULL;
