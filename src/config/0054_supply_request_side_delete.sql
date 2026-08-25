ALTER TABLE `product_supply_requests`
  ADD COLUMN `requester_deleted_at` timestamp(3) NULL AFTER `owner_unread`;
--> statement-breakpoint
ALTER TABLE `product_supply_requests`
  ADD COLUMN `owner_deleted_at` timestamp(3) NULL AFTER `requester_deleted_at`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `requester_deleted_at` timestamp(3) NULL AFTER `owner_unread`;
--> statement-breakpoint
ALTER TABLE `inputs_supply_requests`
  ADD COLUMN `owner_deleted_at` timestamp(3) NULL AFTER `requester_deleted_at`;
