-- Align partial service_business_profiles rows with Drizzle schema.
-- specialty_payload is defined in 0078; if an older table still has specialty_profile,
-- rename it manually or via scripts/_fix-service-bp-columns.ts before migrate.
-- Drop leftover goods-style `roles` column when present.

ALTER TABLE `service_business_profiles`
  DROP COLUMN `roles`;
