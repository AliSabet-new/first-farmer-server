-- Remove all business / supplier marketplace tables and related rows.

SET FOREIGN_KEY_CHECKS = 0;
--> statement-breakpoint

DROP TABLE IF EXISTS `business_type_members`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_inputs_profiles`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_coworkers`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_follows`;
--> statement-breakpoint
DROP TABLE IF EXISTS `catalog_products`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_profiles`;
--> statement-breakpoint
DROP TABLE IF EXISTS `supplier_applications`;
--> statement-breakpoint
DROP TABLE IF EXISTS `business_types`;
--> statement-breakpoint

SET FOREIGN_KEY_CHECKS = 1;
--> statement-breakpoint

DELETE FROM `listing_reviews`
WHERE `entity_type` = 'BUSINESS';
--> statement-breakpoint

DELETE FROM `listing_equipment_profiles`
WHERE `entity_type` = 'BUSINESS';
--> statement-breakpoint

DELETE FROM `user_saved_items`
WHERE `entity_type` = 'BUSINESS';
--> statement-breakpoint

DELETE FROM `track_events`
WHERE `entity_type` = 'BUSINESS';
--> statement-breakpoint

DELETE FROM `entity_metrics`
WHERE `entity_type` = 'BUSINESS';
--> statement-breakpoint

DELETE FROM `notifications`
WHERE `type` = 'BUSINESS_APPROVAL';
--> statement-breakpoint

UPDATE `videos`
SET `entity_type` = 'NONE', `entity_id` = NULL
WHERE `entity_type` IN ('SUPPLIER_APPLICATION', 'BUSINESS');
--> statement-breakpoint

ALTER TABLE `owner_product_registrations`
  DROP FOREIGN KEY `fk_opr_business`;
--> statement-breakpoint

ALTER TABLE `owner_product_registrations`
  DROP COLUMN `business_id`;
--> statement-breakpoint

ALTER TABLE `listing_reviews`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT') NOT NULL;
--> statement-breakpoint

ALTER TABLE `listing_equipment_profiles`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT') NOT NULL;
--> statement-breakpoint

ALTER TABLE `user_saved_items`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','FEED_ITEM','ARTICLE') NOT NULL;
--> statement-breakpoint

ALTER TABLE `notifications`
  MODIFY `type` enum('ORDER','ORDER_STATUS','PAYMENT','VENDOR_APPROVAL','PRODUCT_APPROVAL','LISTING_APPROVAL','COMMENT_APPROVAL','RATING','SYSTEM','PROMOTION','MESSAGE') NOT NULL;
--> statement-breakpoint

ALTER TABLE `track_events`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','MARKET_HUB') NOT NULL;
--> statement-breakpoint

ALTER TABLE `entity_metrics`
  MODIFY `entity_type` enum('CLASSIFIED','OWNER_PRODUCT','PRODUCT','VENDOR','FEED_ITEM','ARTICLE','EVENT','MARKET_HUB') NOT NULL;
--> statement-breakpoint

ALTER TABLE `videos`
  MODIFY `entity_type` enum('NONE','CLASSIFIED','OWNER_PRODUCT') NOT NULL DEFAULT 'NONE';
