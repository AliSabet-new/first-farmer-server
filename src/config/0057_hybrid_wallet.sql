ALTER TABLE `wallets`
  ADD COLUMN `credit_limit` decimal(14,2) NOT NULL DEFAULT '0' AFTER `balance`;
--> statement-breakpoint
ALTER TABLE `wallets`
  ADD COLUMN `balance_held` decimal(14,2) NOT NULL DEFAULT '0' AFTER `credit_limit`;
--> statement-breakpoint
ALTER TABLE `wallets`
  ADD COLUMN `lock_reason` enum('ADMIN','CREDIT_LIMIT','FRAUD') NULL AFTER `is_locked`;
--> statement-breakpoint
ALTER TABLE `wallets`
  ADD COLUMN `locked_at` timestamp(3) NULL AFTER `lock_reason`;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  MODIFY `type` enum('DEPOSIT','WITHDRAW','PURCHASE','REFUND','ADJUSTMENT','HOLD','RELEASE','FORFEIT','PAYOUT') NOT NULL;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  ADD COLUMN `held_after` decimal(14,2) NULL AFTER `balance_after`;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  ADD COLUMN `reference_type` varchar(64) NULL AFTER `reference_code`;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  ADD COLUMN `reference_id` varchar(64) NULL AFTER `reference_type`;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  ADD COLUMN `hold_id` bigint unsigned NULL AFTER `reference_id`;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `wallet_holds` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `wallet_id` bigint unsigned NOT NULL,
  `user_id` bigint unsigned NOT NULL,
  `amount` decimal(14,2) NOT NULL,
  `reason` enum('SUPPLIER_COLLATERAL','CONTRACT_DEPOSIT','CONTRACT_FINAL','PLATFORM_RESERVE','OTHER') NOT NULL DEFAULT 'OTHER',
  `status` enum('ACTIVE','RELEASED','FORFEITED') NOT NULL DEFAULT 'ACTIVE',
  `reference_type` varchar(64) NULL,
  `reference_id` varchar(64) NULL,
  `description` text NULL,
  `released_at` timestamp(3) NULL,
  `forfeited_at` timestamp(3) NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  KEY `ix_wallet_holds_wallet_status` (`wallet_id`, `status`),
  KEY `ix_wallet_holds_user_status` (`user_id`, `status`),
  KEY `ix_wallet_holds_reference` (`reference_type`, `reference_id`),
  CONSTRAINT `wallet_holds_wallet_id_wallets_id_fk`
    FOREIGN KEY (`wallet_id`) REFERENCES `wallets` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `wallet_holds_user_id_users_id_fk`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  ADD CONSTRAINT `wallet_transactions_hold_id_wallet_holds_id_fk`
  FOREIGN KEY (`hold_id`) REFERENCES `wallet_holds` (`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  ADD INDEX `ix_wallet_transactions_reference_code` (`reference_code`);
