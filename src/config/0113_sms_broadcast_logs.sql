CREATE TABLE IF NOT EXISTS `sms_broadcast_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `phone` varchar(20) NOT NULL,
  `kind` enum('classified','owner-product','inputs-equipment','product-supplier') NOT NULL,
  `title` varchar(255) NOT NULL,
  `sent_title` varchar(32) NOT NULL,
  `ok` boolean NOT NULL DEFAULT false,
  `error` varchar(500) NULL,
  `user_id` bigint unsigned NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ix_sms_broadcast_logs_phone` (`phone`),
  KEY `ix_sms_broadcast_logs_kind_phone` (`kind`, `phone`),
  KEY `ix_sms_broadcast_logs_created` (`created_at`),
  KEY `ix_sms_broadcast_logs_user` (`user_id`),
  CONSTRAINT `fk_sms_broadcast_logs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
