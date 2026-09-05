-- Thin business_profiles to a parent shell: branding lives on stack child tables.
-- name / description / logo / cover / gallery belong on product|inputs|equipment_business_profiles.

ALTER TABLE `business_profiles`
  DROP COLUMN `name`,
  DROP COLUMN `description`,
  DROP COLUMN `logo_path`,
  DROP COLUMN `cover_path`,
  DROP COLUMN `gallery_paths`;
