-- Headroom for listing order codes beyond the historic 8-digit bands (30M/40M).
-- Allocator rolls into longer decades; varchar(12) was the hard DB ceiling.
ALTER TABLE `classified_listings`
  MODIFY COLUMN `order_code` varchar(20) NOT NULL;
--> statement-breakpoint
ALTER TABLE `owner_product_registrations`
  MODIFY COLUMN `order_code` varchar(20) NOT NULL;
