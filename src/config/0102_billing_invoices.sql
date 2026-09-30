CREATE TABLE IF NOT EXISTS `invoices` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `public_id` char(36) NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `status` enum('ISSUED','VOID') NOT NULL DEFAULT 'ISSUED',
  `source_type` enum('PAYMENT','WALLET_PURCHASE','ADMIN_ADJUST','MANUAL') NOT NULL,
  `source_id` varchar(64) NULL,
  `amount` decimal(14,2) NOT NULL,
  `currency_code` char(3) NOT NULL DEFAULT 'IRR',
  `title` varchar(255) NOT NULL,
  `description` text NULL,
  `line_items` json NULL,
  `metadata` json NULL,
  `issued_at` timestamp(3) NOT NULL,
  `voided_at` timestamp(3) NULL,
  `issued_by_admin_id` bigint unsigned NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_invoices_public_id` (`public_id`),
  UNIQUE KEY `uk_invoices_source` (`source_type`, `source_id`),
  KEY `ix_invoices_user_status` (`user_id`, `status`),
  KEY `ix_invoices_issued_at` (`issued_at`),
  CONSTRAINT `invoices_user_id_users_id_fk`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `invoices_issued_by_admin_id_users_id_fk`
    FOREIGN KEY (`issued_by_admin_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
