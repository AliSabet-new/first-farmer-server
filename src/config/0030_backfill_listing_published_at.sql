-- Backfill published_at for approved listings that were left NULL by admin approve
-- (form sent publishedAt:null and skipped auto-stamp). Feeds require a usable date
-- for expiry windows; null previously failed `published_at >= visible_since`.

UPDATE owner_product_registrations
SET published_at = COALESCE(updated_at, created_at, NOW(3))
WHERE approval_status = 'APPROVED'
  AND status = 'ACTIVE'
  AND deleted_at IS NULL
  AND published_at IS NULL;
--> statement-breakpoint
UPDATE classified_listings
SET published_at = COALESCE(updated_at, created_at, NOW(3))
WHERE approval_status = 'APPROVED'
  AND status = 'ACTIVE'
  AND deleted_at IS NULL
  AND published_at IS NULL;
