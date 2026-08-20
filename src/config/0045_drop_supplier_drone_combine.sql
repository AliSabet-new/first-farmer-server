-- Remove product-supplier, drone, and combine marketplace tables and rows.
-- INPUTS (نهاده) businesses and applications are kept.

SET FOREIGN_KEY_CHECKS = 0;
--> statement-breakpoint

DROP TABLE IF EXISTS `marketplace_orders`;
--> statement-breakpoint
DROP TABLE IF EXISTS `marketplace_proposals`;
--> statement-breakpoint
DROP TABLE IF EXISTS `marketplace_requests`;
--> statement-breakpoint
DROP TABLE IF EXISTS `supplier_product_media`;
--> statement-breakpoint
DROP TABLE IF EXISTS `supplier_products`;
--> statement-breakpoint
DROP TABLE IF EXISTS `product_offers`;
--> statement-breakpoint
DROP TABLE IF EXISTS `equipment_service_orders`;
--> statement-breakpoint
DROP TABLE IF EXISTS `equipment_service_quotes`;
--> statement-breakpoint
DROP TABLE IF EXISTS `equipment_service_requests`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_equipment_offerings`;
--> statement-breakpoint
DROP TABLE IF EXISTS `equipment_types`;
--> statement-breakpoint
DROP TABLE IF EXISTS `supplier_trust_verifications`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_supplier_profiles`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_drone_profiles`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_combine_profiles`;
--> statement-breakpoint

SET FOREIGN_KEY_CHECKS = 1;
--> statement-breakpoint

UPDATE `owner_product_registrations` opr
INNER JOIN `business_profiles` bp ON bp.id = opr.business_id
SET opr.business_id = NULL
WHERE bp.kind IN ('SUPPLIER', 'DRONE', 'COMBINE');
--> statement-breakpoint

UPDATE `supplier_applications`
SET `business_profile_id` = NULL
WHERE `application_category` IN ('SUPPLIER', 'DRONE', 'COMBINE');
--> statement-breakpoint

UPDATE `business_profiles`
SET `source_application_id` = NULL
WHERE `kind` IN ('SUPPLIER', 'DRONE', 'COMBINE');
--> statement-breakpoint

DELETE FROM `business_profiles`
WHERE `kind` IN ('SUPPLIER', 'DRONE', 'COMBINE');
--> statement-breakpoint

DELETE FROM `supplier_applications`
WHERE `application_category` IN ('SUPPLIER', 'DRONE', 'COMBINE');
--> statement-breakpoint

DELETE FROM `business_types`
WHERE `slug` IN ('supplier', 'drone', 'combine');
--> statement-breakpoint

DELETE FROM `user_saved_items`
WHERE `entity_type` IN ('SERVICE_REQUEST', 'PRODUCT_OFFER', 'MARKETPLACE_REQUEST', 'EQUIPMENT_OFFERING');
--> statement-breakpoint

DELETE FROM `track_events`
WHERE `entity_type` IN ('SERVICE_REQUEST', 'PRODUCT_OFFER', 'MARKETPLACE_REQUEST', 'EQUIPMENT_OFFERING');
--> statement-breakpoint

DELETE FROM `entity_metrics`
WHERE `entity_type` IN ('SERVICE_REQUEST', 'PRODUCT_OFFER', 'MARKETPLACE_REQUEST', 'EQUIPMENT_OFFERING');
--> statement-breakpoint

DELETE FROM `notifications`
WHERE `type` IN ('MARKETPLACE_REQUEST', 'MARKETPLACE_PROPOSAL', 'EQUIPMENT_REQUEST', 'EQUIPMENT_QUOTE');
--> statement-breakpoint

DELETE FROM `search_events`
WHERE `resource` IN ('equipment', 'suppliers');
--> statement-breakpoint

ALTER TABLE `business_profiles`
  DROP COLUMN `equipment_capabilities`;
--> statement-breakpoint

ALTER TABLE `supplier_applications`
  DROP COLUMN `equipment_capabilities`;
--> statement-breakpoint

ALTER TABLE `business_profiles`
  MODIFY `kind` enum('INPUTS') NOT NULL DEFAULT 'INPUTS';
--> statement-breakpoint

ALTER TABLE `supplier_applications`
  MODIFY `application_category` enum('INPUTS') NOT NULL DEFAULT 'INPUTS';
--> statement-breakpoint

ALTER TABLE `user_saved_items`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','FEED_ITEM','ARTICLE','BUSINESS') NOT NULL;
--> statement-breakpoint

ALTER TABLE `notifications`
  MODIFY `type` enum('ORDER','ORDER_STATUS','PAYMENT','VENDOR_APPROVAL','PRODUCT_APPROVAL','LISTING_APPROVAL','COMMENT_APPROVAL','RATING','SYSTEM','PROMOTION','MESSAGE','BUSINESS_APPROVAL') NOT NULL;
--> statement-breakpoint

ALTER TABLE `search_events`
  MODIFY `resource` enum('listings','classified','feed','articles','market_prices') NOT NULL;
--> statement-breakpoint

ALTER TABLE `track_events`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','MARKET_HUB','BUSINESS') NOT NULL;
--> statement-breakpoint

ALTER TABLE `entity_metrics`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','MARKET_HUB','BUSINESS') NOT NULL;
--> statement-breakpoint

INSERT INTO `business_types` (`slug`, `name`, `description`, `is_active`, `sort_order`)
SELECT 'inputs', 'نهاده', 'تأمین‌کننده نهاده‌های کشاورزی', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM `business_types` WHERE `slug` = 'inputs');
