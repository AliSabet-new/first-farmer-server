ALTER TABLE `wallets`
  ADD COLUMN `bonus_balance` decimal(14,2) NOT NULL DEFAULT '0' AFTER `balance`;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  ADD COLUMN `bonus_after` decimal(14,2) NULL AFTER `balance_after`;
--> statement-breakpoint
ALTER TABLE `wallet_transactions`
  MODIFY `type` enum('DEPOSIT','WITHDRAW','PURCHASE','REFUND','ADJUSTMENT','HOLD','RELEASE','FORFEIT','PAYOUT','BONUS_CREDIT') NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `referral_codes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `code` varchar(16) NOT NULL,
  `max_invites` int NOT NULL DEFAULT 5,
  `invite_count` int NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_referral_codes_user_id` (`user_id`),
  UNIQUE KEY `uk_referral_codes_code` (`code`),
  CONSTRAINT `referral_codes_user_id_users_id_fk`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `referrals` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `referrer_user_id` bigint unsigned NOT NULL,
  `invitee_user_id` bigint unsigned NOT NULL,
  `code` varchar(16) NOT NULL,
  `bonus_amount` decimal(14,2) NOT NULL,
  `status` enum('COMPLETED') NOT NULL DEFAULT 'COMPLETED',
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_referrals_invitee` (`invitee_user_id`),
  KEY `ix_referrals_referrer` (`referrer_user_id`),
  KEY `ix_referrals_code` (`code`),
  CONSTRAINT `referrals_referrer_user_id_users_id_fk`
    FOREIGN KEY (`referrer_user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `referrals_invitee_user_id_users_id_fk`
    FOREIGN KEY (`invitee_user_id`) REFERENCES `users` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
