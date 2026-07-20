ALTER TABLE `supplier_applications` ADD `application_category` enum('SUPPLIER','DRONE','COMBINE') NOT NULL DEFAULT 'SUPPLIER';--> statement-breakpoint
UPDATE `supplier_applications`
SET `application_category` = CASE
  WHEN JSON_CONTAINS(COALESCE(`equipment_capabilities`, JSON_ARRAY()), '"DRONE"')
    AND NOT JSON_CONTAINS(COALESCE(`equipment_capabilities`, JSON_ARRAY()), '"COMBINE"') THEN 'DRONE'
  WHEN JSON_CONTAINS(COALESCE(`equipment_capabilities`, JSON_ARRAY()), '"COMBINE"')
    AND NOT JSON_CONTAINS(COALESCE(`equipment_capabilities`, JSON_ARRAY()), '"DRONE"') THEN 'COMBINE'
  ELSE 'SUPPLIER'
END;--> statement-breakpoint
CREATE INDEX `ix_supplier_apps_user_category_status` ON `supplier_applications` (`user_id`,`application_category`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `uk_business_profiles_source_app` ON `business_profiles` (`source_application_id`);
