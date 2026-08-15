ALTER TABLE `classified_listings`
  ADD COLUMN `first_message` tinyint(1) NOT NULL DEFAULT 0 AFTER `published_at`;
--> statement-breakpoint
ALTER TABLE `owner_product_registrations`
  ADD COLUMN `first_message` tinyint(1) NOT NULL DEFAULT 0 AFTER `published_at`;
