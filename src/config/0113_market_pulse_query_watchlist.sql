-- Market Pulse free-text query watchlist (non-hub demand alerts).
CREATE TABLE IF NOT EXISTS `market_pulse_query_watchlist` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `query` varchar(100) NOT NULL,
  `lane` varchar(40) NOT NULL DEFAULT 'products',
  `notify_enabled` boolean NOT NULL DEFAULT true,
  `last_notified_at` timestamp(3) NULL DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_market_pulse_query_watchlist_user_query_lane` (`user_id`, `query`, `lane`),
  KEY `ix_market_pulse_query_watchlist_user` (`user_id`, `created_at`),
  KEY `ix_market_pulse_query_watchlist_notify` (`notify_enabled`, `lane`),
  CONSTRAINT `market_pulse_query_watchlist_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
