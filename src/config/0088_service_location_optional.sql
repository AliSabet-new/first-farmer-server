-- Make HQ city/province optional on service applications & profiles.
-- Location is map pin + address; city picker is no longer required.

ALTER TABLE `service_applications`
  MODIFY `province_id` int unsigned NULL,
  MODIFY `city_id` int unsigned NULL;

--> statement-breakpoint

ALTER TABLE `service_profiles`
  MODIFY `province_id` int unsigned NULL,
  MODIFY `city_id` int unsigned NULL;
