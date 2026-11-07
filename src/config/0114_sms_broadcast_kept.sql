ALTER TABLE `sms_broadcast_logs`
  ADD COLUMN `kept` boolean NOT NULL DEFAULT false AFTER `ok`;
