CREATE TABLE IF NOT EXISTS `request_alert_sms_accounts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `credits_remaining` int NOT NULL DEFAULT 0,
  `period_free_used` int NOT NULL DEFAULT 0,
  `period_started_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_request_alert_sms_accounts_user` (`user_id`),
  KEY `ix_request_alert_sms_accounts_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_request_alert_sms_accounts_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `request_alert_sms_ledger` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `delta` int NOT NULL,
  `reason` enum('FREE_QUOTA','SEND','PACK_PURCHASE') NOT NULL,
  `alert_kind` enum('SUPPLY','SERVICE') NULL,
  `request_id` bigint unsigned NULL,
  `description` varchar(255) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_request_alert_sms_ledger_user` (`user_id`),
  KEY `ix_request_alert_sms_ledger_deleted_at` (`deleted_at`),
  CONSTRAINT `fk_request_alert_sms_ledger_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
