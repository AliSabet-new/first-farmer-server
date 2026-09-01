ALTER TABLE `product_business_profiles`
  ADD COLUMN `logo_path` varchar(500) NULL,
  ADD COLUMN `cover_path` varchar(500) NULL,
  ADD COLUMN `gallery_paths` json NOT NULL DEFAULT ('[]'),
  ADD COLUMN `video_public_id` char(36) NULL;--> statement-breakpoint
ALTER TABLE `inputs_business_profiles`
  ADD COLUMN `logo_path` varchar(500) NULL,
  ADD COLUMN `cover_path` varchar(500) NULL,
  ADD COLUMN `gallery_paths` json NOT NULL DEFAULT ('[]'),
  ADD COLUMN `video_public_id` char(36) NULL;--> statement-breakpoint
UPDATE `product_business_profiles` AS pbp
INNER JOIN `business_profiles` AS bp ON bp.id = pbp.business_id
SET
  pbp.logo_path = bp.logo_path,
  pbp.cover_path = bp.cover_path,
  pbp.gallery_paths = bp.gallery_paths;--> statement-breakpoint
UPDATE `inputs_business_profiles` AS ibp
INNER JOIN `business_profiles` AS bp ON bp.id = ibp.business_id
SET
  ibp.logo_path = bp.logo_path,
  ibp.cover_path = bp.cover_path,
  ibp.gallery_paths = bp.gallery_paths;--> statement-breakpoint
UPDATE `product_business_profiles` AS pbp
INNER JOIN `videos` AS v ON v.entity_type = 'BUSINESS' AND v.entity_id = pbp.business_id AND v.deleted_at IS NULL
SET pbp.video_public_id = v.public_id
WHERE pbp.video_public_id IS NULL;--> statement-breakpoint
UPDATE `inputs_business_profiles` AS ibp
INNER JOIN `videos` AS v ON v.entity_type = 'BUSINESS' AND v.entity_id = ibp.business_id AND v.deleted_at IS NULL
SET ibp.video_public_id = v.public_id
WHERE ibp.video_public_id IS NULL;
