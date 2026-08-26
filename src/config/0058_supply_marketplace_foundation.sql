-- Supply marketplace foundation: matching/waves/promo/bid-caps, contract prep, RFP credits.
-- Defaults keep Phase 0 free behaviour (CONTACT_ONLY, NORMAL promo, unlimited bids until APIs enforce caps).

ALTER TABLE `business_profiles`
  ADD COLUMN `collateral_required` decimal(14,2) NOT NULL DEFAULT '0' AFTER `trust_score`;
--> statement-breakpoint
ALTER TABLE `business_profiles`
  ADD COLUMN `collateral_held_amount` decimal(14,2) NOT NULL DEFAULT '0' AFTER `collateral_required`;
--> statement-breakpoint
ALTER TABLE `business_profiles`
  ADD COLUMN `escrow_eligible` boolean NOT NULL DEFAULT false AFTER `collateral_held_amount`;
--> statement-breakpoint
ALTER TABLE `business_profiles`
  ADD COLUMN `strike_count` int unsigned NOT NULL DEFAULT 0 AFTER `escrow_eligible`;
--> statement-breakpoint
ALTER TABLE `business_profiles`
  ADD COLUMN `escrow_banned_at` timestamp(3) NULL AFTER `strike_count`;
--> statement-breakpoint
ALTER TABLE `business_profiles`
  ADD INDEX `ix_business_profiles_escrow` (`escrow_eligible`, `escrow_banned_at`);
--> statement-breakpoint

ALTER TABLE `product_supply_requests`
  ADD COLUMN `activity_categories` json NOT NULL DEFAULT ('[]') AFTER `expires_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `wave_gold_opens_at` timestamp(3) NULL AFTER `activity_categories`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `wave_green_opens_at` timestamp(3) NULL AFTER `wave_gold_opens_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `wave_base_opens_at` timestamp(3) NULL AFTER `wave_green_opens_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `promotion_tier` enum('NORMAL','QUICK','PINNED') NOT NULL DEFAULT 'NORMAL' AFTER `wave_base_opens_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `promotion_paid_at` timestamp(3) NULL AFTER `promotion_tier`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `promotion_payment_public_id` char(36) NULL AFTER `promotion_paid_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `quick_until` timestamp(3) NULL AFTER `promotion_payment_public_id`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `pin_until` timestamp(3) NULL AFTER `quick_until`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `max_bid_count` int unsigned NULL AFTER `pin_until`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `bid_slots_purchased` int unsigned NOT NULL DEFAULT 0 AFTER `max_bid_count`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `bid_count` int unsigned NOT NULL DEFAULT 0 AFTER `bid_slots_purchased`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD INDEX `ix_psr_inbox_promo` (`status`, `promotion_tier`, `pin_until`);
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD INDEX `ix_psr_inbox_waves` (`status`, `wave_gold_opens_at`, `wave_green_opens_at`, `wave_base_opens_at`);
--> statement-breakpoint

ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `activity_categories` json NOT NULL DEFAULT ('[]') AFTER `expires_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `wave_gold_opens_at` timestamp(3) NULL AFTER `activity_categories`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `wave_green_opens_at` timestamp(3) NULL AFTER `wave_gold_opens_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `wave_base_opens_at` timestamp(3) NULL AFTER `wave_green_opens_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `promotion_tier` enum('NORMAL','QUICK','PINNED') NOT NULL DEFAULT 'NORMAL' AFTER `wave_base_opens_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `promotion_paid_at` timestamp(3) NULL AFTER `promotion_tier`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `promotion_payment_public_id` char(36) NULL AFTER `promotion_paid_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `quick_until` timestamp(3) NULL AFTER `promotion_payment_public_id`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `pin_until` timestamp(3) NULL AFTER `quick_until`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `max_bid_count` int unsigned NULL AFTER `pin_until`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `bid_slots_purchased` int unsigned NOT NULL DEFAULT 0 AFTER `max_bid_count`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `bid_count` int unsigned NOT NULL DEFAULT 0 AFTER `bid_slots_purchased`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD INDEX `ix_isr_inbox_promo` (`status`, `promotion_tier`, `pin_until`);
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD INDEX `ix_isr_inbox_waves` (`status`, `wave_gold_opens_at`, `wave_green_opens_at`, `wave_base_opens_at`);
--> statement-breakpoint

ALTER TABLE `product_supply_bids`
  ADD COLUMN `deposit_amount` decimal(18,2) NULL AFTER `listing_id`;
--> statement-breakpoint
ALTER TABLE `product_supply_bids`
  ADD COLUMN `deposit_currency` char(3) NOT NULL DEFAULT 'IRR' AFTER `deposit_amount`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_bids`
  ADD COLUMN `deposit_amount` decimal(18,2) NULL AFTER `listing_id`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_bids`
  ADD COLUMN `deposit_currency` char(3) NOT NULL DEFAULT 'IRR' AFTER `deposit_amount`;
--> statement-breakpoint

-- Add covering index first so fk_pso_request can leave uk_pso_request.
ALTER TABLE `product_supply_orders`
  ADD INDEX `ix_pso_request` (`request_id`, `status`);
--> statement-breakpoint
ALTER TABLE `product_supply_orders` DROP INDEX `uk_pso_request`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `mode` enum('CONTACT_ONLY','ESCROW') NOT NULL DEFAULT 'CONTACT_ONLY' AFTER `unit`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  MODIFY `status` enum(
    'ACCEPTED','PENDING_PAYMENT','ACTIVE','AWAITING_DELIVERY','INSPECTION_PENDING','INSPECTION_FAILED',
    'AWAITING_FINAL_PAYMENT','PAYOUT_PENDING','COMPLETED','DISPUTED','CANCELLED','PENALIZED'
  ) NOT NULL DEFAULT 'ACCEPTED';
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `platform_fee_amount` decimal(18,2) NOT NULL DEFAULT '0' AFTER `status`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `deposit_amount` decimal(18,2) NOT NULL DEFAULT '0' AFTER `platform_fee_amount`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `contract_total` decimal(18,2) NULL AFTER `deposit_amount`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `final_due_amount` decimal(18,2) NULL AFTER `contract_total`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `amount_paid_by_buyer` decimal(18,2) NOT NULL DEFAULT '0' AFTER `final_due_amount`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `amount_held` decimal(18,2) NOT NULL DEFAULT '0' AFTER `amount_paid_by_buyer`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `amount_paid_to_supplier` decimal(18,2) NOT NULL DEFAULT '0' AFTER `amount_held`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `delivery_due_at` timestamp(3) NULL AFTER `amount_paid_to_supplier`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `delivered_at` timestamp(3) NULL AFTER `delivery_due_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `accepted_at` timestamp(3) NULL AFTER `delivered_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `completed_at` timestamp(3) NULL AFTER `accepted_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `cancelled_at` timestamp(3) NULL AFTER `completed_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `cancel_reason` text NULL AFTER `cancelled_at`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `penalty_amount` decimal(18,2) NULL AFTER `cancel_reason`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD COLUMN `penalty_beneficiary` enum('BUYER','PLATFORM','SPLIT') NULL AFTER `penalty_amount`;
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD INDEX `ix_pso_requester` (`requester_user_id`, `status`);
--> statement-breakpoint
ALTER TABLE `product_supply_orders`
  ADD INDEX `ix_pso_delivery_sla` (`status`, `delivery_due_at`);
--> statement-breakpoint

-- Add covering index first so fk_iso_request can leave uk_iso_request.
ALTER TABLE `inputs_supply_orders`
  ADD INDEX `ix_iso_request` (`request_id`, `status`);
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders` DROP INDEX `uk_iso_request`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `mode` enum('CONTACT_ONLY','ESCROW') NOT NULL DEFAULT 'CONTACT_ONLY' AFTER `unit`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  MODIFY `status` enum(
    'ACCEPTED','PENDING_PAYMENT','ACTIVE','AWAITING_DELIVERY','INSPECTION_PENDING','INSPECTION_FAILED',
    'AWAITING_FINAL_PAYMENT','PAYOUT_PENDING','COMPLETED','DISPUTED','CANCELLED','PENALIZED'
  ) NOT NULL DEFAULT 'ACCEPTED';
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `platform_fee_amount` decimal(18,2) NOT NULL DEFAULT '0' AFTER `status`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `deposit_amount` decimal(18,2) NOT NULL DEFAULT '0' AFTER `platform_fee_amount`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `contract_total` decimal(18,2) NULL AFTER `deposit_amount`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `final_due_amount` decimal(18,2) NULL AFTER `contract_total`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `amount_paid_by_buyer` decimal(18,2) NOT NULL DEFAULT '0' AFTER `final_due_amount`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `amount_held` decimal(18,2) NOT NULL DEFAULT '0' AFTER `amount_paid_by_buyer`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `amount_paid_to_supplier` decimal(18,2) NOT NULL DEFAULT '0' AFTER `amount_held`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `delivery_due_at` timestamp(3) NULL AFTER `amount_paid_to_supplier`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `delivered_at` timestamp(3) NULL AFTER `delivery_due_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `accepted_at` timestamp(3) NULL AFTER `delivered_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `completed_at` timestamp(3) NULL AFTER `accepted_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `cancelled_at` timestamp(3) NULL AFTER `completed_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `cancel_reason` text NULL AFTER `cancelled_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `penalty_amount` decimal(18,2) NULL AFTER `cancel_reason`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD COLUMN `penalty_beneficiary` enum('BUYER','PLATFORM','SPLIT') NULL AFTER `penalty_amount`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD INDEX `ix_iso_requester` (`requester_user_id`, `status`);
--> statement-breakpoint
ALTER TABLE `inputs_supply_orders`
  ADD INDEX `ix_iso_delivery_sla` (`status`, `delivery_due_at`);
--> statement-breakpoint

ALTER TABLE `payments`
  MODIFY `purpose` enum(
    'WALLET_TOPUP','LISTING_PROMOTION','SUPPLY_REQUEST_PROMOTION','SUPPLIER_RFP_PACK',
    'SUPPLY_ACCEPT_FEE','SUPPLY_CONTRACT_DEPOSIT','SUPPLY_FINAL_PAYMENT','TRUST_FEATURED_FEE'
  ) NOT NULL;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS `supplier_rfp_credit_accounts` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `business_id` bigint unsigned NOT NULL,
  `credits_remaining` int unsigned NOT NULL DEFAULT 0,
  `period_free_used` int unsigned NOT NULL DEFAULT 0,
  `period_started_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_supplier_rfp_credit_accounts_business` (`business_id`),
  CONSTRAINT `supplier_rfp_credit_accounts_business_id_fk`
    FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `supplier_rfp_credit_ledger` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `business_id` bigint unsigned NOT NULL,
  `delta` int NOT NULL,
  `reason` enum('PACK_PURCHASE','FREE_QUOTA','VIEW_CONSUME','ADMIN','REFUND') NOT NULL,
  `stack_kind` enum('PRODUCT','INPUTS') NULL,
  `request_id` bigint unsigned NULL,
  `payment_ref` varchar(100) NULL,
  `description` text NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `ix_srcl_business_created` (`business_id`, `created_at`),
  KEY `ix_srcl_request` (`stack_kind`, `request_id`),
  CONSTRAINT `supplier_rfp_credit_ledger_business_id_fk`
    FOREIGN KEY (`business_id`) REFERENCES `business_profiles` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
