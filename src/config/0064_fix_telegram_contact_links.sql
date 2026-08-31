-- Fix telegram links that were normalized to instagram.com by an older client helper.

UPDATE `business_applications`
SET `telegram_url` = REPLACE(`telegram_url`, 'https://instagram.com/', 'https://t.me/')
WHERE `telegram_url` LIKE '%instagram.com/%';
--> statement-breakpoint
UPDATE `business_profiles`
SET `telegram_url` = REPLACE(`telegram_url`, 'https://instagram.com/', 'https://t.me/')
WHERE `telegram_url` LIKE '%instagram.com/%';
