ALTER TABLE `listing_reviews` MODIFY `approval_status` enum('APPROVED','PENDING','REJECTED') NOT NULL DEFAULT 'PENDING';
--> statement-breakpoint
CREATE INDEX `ix_listing_reviews_approval` ON `listing_reviews` (`approval_status`,`created_at`);
