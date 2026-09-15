-- Open marketplace service requests must await admin approval (supply RFP parity).
ALTER TABLE `service_requests`
  ALTER COLUMN `status` SET DEFAULT 'PENDING_ADMIN',
  ALTER COLUMN `approval_status` SET DEFAULT 'PENDING';
