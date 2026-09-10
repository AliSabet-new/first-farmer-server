-- Phase 1: service provider profile comments reuse listing_reviews.
-- entity_id = service_profiles.id when entity_type = SERVICE_PROFILE.
-- Later phases may gate create on completed service_requests.

ALTER TABLE `listing_reviews`
  MODIFY `entity_type` enum(
    'CLASSIFIED',
    'OWNER_PRODUCT',
    'PRODUCT_SUPPLIER_LISTING',
    'INPUTS_SUPPLIER_LISTING',
    'EQUIPMENT_SUPPLIER_LISTING',
    'SERVICE_PROFILE'
  ) NOT NULL;
