-- Market Pulse authenticated watchlist + opt-in price alerts.
CREATE TABLE IF NOT EXISTS `market_pulse_watchlist` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `tracked_item_id` int unsigned NOT NULL,
  `commodity_id` int unsigned NOT NULL,
  `name` varchar(160) NOT NULL,
  `unit` varchar(40) DEFAULT NULL,
  `notify_enabled` boolean NOT NULL DEFAULT true,
  `last_notified_date` date DEFAULT NULL,
  `baseline_price` decimal(15, 2) DEFAULT NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_market_pulse_watchlist_user_item` (`user_id`, `tracked_item_id`),
  KEY `ix_market_pulse_watchlist_user` (`user_id`, `created_at`),
  KEY `ix_market_pulse_watchlist_notify` (`notify_enabled`, `tracked_item_id`),
  CONSTRAINT `market_pulse_watchlist_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `market_pulse_watchlist_tracked_item_id_fk` FOREIGN KEY (`tracked_item_id`) REFERENCES `market_hub_tracked_items` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `market_pulse_watchlist_commodity_id_fk` FOREIGN KEY (`commodity_id`) REFERENCES `price_commodities` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
);
