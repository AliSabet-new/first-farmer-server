-- Who cancelled a service job (requester vs accepted/targeted provider).
ALTER TABLE `service_requests`
  ADD COLUMN `cancelled_by` ENUM('REQUESTER', 'PROVIDER') NULL AFTER `cancel_reason`;
