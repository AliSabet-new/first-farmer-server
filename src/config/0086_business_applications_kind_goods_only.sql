-- Ensure business_applications.kind no longer includes SERVICE
-- (0085 may no-op this ALTER on some runners).
ALTER TABLE `business_applications`
  MODIFY `kind` enum('PRODUCT','INPUTS','EQUIPMENT') NOT NULL;
