ALTER TABLE `supplier_applications`
  MODIFY `application_category` enum('SUPPLIER','DRONE','COMBINE','INPUTS') NOT NULL DEFAULT 'SUPPLIER';
--> statement-breakpoint

ALTER TABLE `business_profiles`
  MODIFY `kind` enum('SUPPLIER','DRONE','COMBINE','INPUTS') NOT NULL DEFAULT 'SUPPLIER';
--> statement-breakpoint

ALTER TABLE `supplier_applications`
  ADD COLUMN `kind_payload` json NULL;
--> statement-breakpoint

UPDATE `supplier_applications`
SET `kind_payload` = JSON_OBJECT()
WHERE `kind_payload` IS NULL;
--> statement-breakpoint

ALTER TABLE `supplier_applications`
  MODIFY `kind_payload` json NOT NULL;
--> statement-breakpoint

CREATE TABLE `business_inputs_profiles` (
  `business_id` bigint unsigned NOT NULL,
  `coverage_notes` text,
  `coverage_province_ids` json DEFAULT (json_array()),
  `coverage_nationwide` boolean NOT NULL DEFAULT false,
  `coverage_export` boolean NOT NULL DEFAULT false,
  `interest_tags` json NOT NULL DEFAULT (json_array()),
  `offered_services` json NOT NULL DEFAULT (json_array()),
  `years_of_experience` int unsigned,
  `inputs_categories` json DEFAULT (json_array()),
  `inputs_roles` json DEFAULT (json_array()),
  `activity_scopes` json DEFAULT (json_array()),
  `whatsapp_phone` varchar(20),
  `specialty_profile` json,
  `specialty_documents` json DEFAULT (json_array()),
  `specialty_completed_at` timestamp(3) NULL,
  `specialty_review_status` enum('NONE','PENDING','APPROVED','REJECTED','CHANGES_REQUESTED') NOT NULL DEFAULT 'NONE',
  `specialty_reject_reason` text,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`business_id`),
  CONSTRAINT `business_inputs_profiles_business_id_fk`
    FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
);
--> statement-breakpoint

INSERT INTO `business_types` (`slug`, `name`, `description`, `is_active`, `sort_order`)
SELECT 'inputs', 'تأمین‌کننده نهاده', 'تأمین و فروش نهاده و تجهیزات کشاورزی', 1, 40
WHERE NOT EXISTS (
  SELECT 1 FROM `business_types` WHERE `slug` = 'inputs'
);
