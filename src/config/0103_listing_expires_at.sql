ALTER TABLE `classified_listings`
  ADD COLUMN `expires_at` timestamp(3) NULL AFTER `published_at`;
--> statement-breakpoint
ALTER TABLE `owner_product_registrations`
  ADD COLUMN `expires_at` timestamp(3) NULL AFTER `published_at`;
