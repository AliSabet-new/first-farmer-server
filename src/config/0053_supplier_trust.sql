ALTER TABLE `business_profiles`
  ADD COLUMN `trust_level` TINYINT UNSIGNED NOT NULL DEFAULT 1 AFTER `status`,
  ADD COLUMN `trust_score` SMALLINT UNSIGNED NULL AFTER `trust_level`;
--> statement-breakpoint
CREATE TABLE `supplier_trust_verifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `business_id` BIGINT UNSIGNED NOT NULL,
  `user_id` BIGINT UNSIGNED NOT NULL,
  `status` ENUM('PENDING','APPROVED','REJECTED','CHANGES_REQUESTED') NOT NULL DEFAULT 'PENDING',
  `kind` ENUM('SPECIALTY','FEATURED') NOT NULL DEFAULT 'SPECIALTY',
  `target_level` TINYINT UNSIGNED NOT NULL DEFAULT 2,
  `national_id` VARCHAR(10) NULL,
  `payload` JSON NULL,
  `documents` JSON NOT NULL,
  `video_path` VARCHAR(512) NULL,
  `reject_reason` TEXT NULL,
  `reviewed_by` BIGINT UNSIGNED NULL,
  `reviewed_at` TIMESTAMP(3) NULL,
  `created_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ix_stv_business` (`business_id`),
  KEY `ix_stv_user_status` (`user_id`, `status`),
  KEY `ix_stv_status_created` (`status`, `created_at`),
  KEY `ix_stv_kind_status` (`kind`, `status`),
  CONSTRAINT `fk_stv_business` FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_stv_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_stv_reviewer` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
);
