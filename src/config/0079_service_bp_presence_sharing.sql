-- service_business_profiles may pre-exist from a partial 0078 apply without this column.
ALTER TABLE `service_business_profiles`
  ADD COLUMN `presence_sharing_enabled` tinyint(1) NOT NULL DEFAULT 0
  AFTER `default_service_radius_km`;
