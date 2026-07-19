ALTER TABLE `supplier_applications` ADD `application_category` enum('SUPPLIER','DRONE','COMBINE') NOT NULL DEFAULT 'SUPPLIER';--> statement-breakpoint
UPDATE `supplier_applications`
SET `application_category` = CASE
  WHEN JSON_CONTAINS(`equipment_capabilities`, CAST('"DRONE"' AS JSON))
    AND NOT JSON_CONTAINS(`equipment_capabilities`, CAST('"COMBINE"' AS JSON)) THEN 'DRONE'
  WHEN JSON_CONTAINS(`equipment_capabilities`, CAST('"COMBINE"' AS JSON))
    AND NOT JSON_CONTAINS(`equipment_capabilities`, CAST('"DRONE"' AS JSON)) THEN 'COMBINE'
  ELSE 'SUPPLIER'
END;--> statement-breakpoint
CREATE INDEX `ix_supplier_apps_user_category_status` ON `supplier_applications` (`user_id`,`application_category`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `uk_business_profiles_source_app` ON `business_profiles` (`source_application_id`);
