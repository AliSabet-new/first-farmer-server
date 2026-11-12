CREATE TABLE IF NOT EXISTS `listing_promotion_records` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `actor_user_id` bigint unsigned NULL,
  `entity_type` enum('CLASSIFIED','OWNER_PRODUCT') NOT NULL,
  `listing_id` bigint unsigned NOT NULL,
  `promotion_type` enum('UPGRADE','QUICK_SALE','SPECIAL_SALE') NULL,
  `source` enum('PURCHASE','ADMIN_GRANT','ADMIN_CLEAR') NOT NULL,
  `amount` decimal(14,2) NULL,
  `special_sale_days` int unsigned NULL,
  `promotion_tier` tinyint unsigned NOT NULL DEFAULT 0,
  `promotion_until` timestamp(3) NULL,
  `promotion_discount_percent` decimal(5,2) NULL,
  `promotion_style_badge` varchar(64) NULL,
  `previous_tier` tinyint unsigned NULL,
  `previous_until` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_lpr_user_created` (`user_id`, `created_at`),
  KEY `ix_lpr_listing` (`entity_type`, `listing_id`, `created_at`),
  KEY `ix_lpr_source_created` (`source`, `created_at`),
  CONSTRAINT `listing_promotion_records_user_id_users_id_fk`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `listing_promotion_records_actor_user_id_users_id_fk`
    FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
