-- Backfill parent contact channels from approved applications when profile fields were left empty
-- (e.g. second-stack approval only merged media, not instagram/telegram/website).

UPDATE `business_profiles` AS `bp`
INNER JOIN (
  SELECT
    `ba`.`business_id`,
    SUBSTRING_INDEX(
      GROUP_CONCAT(NULLIF(TRIM(`ba`.`website_url`), '') ORDER BY `ba`.`reviewed_at` DESC, `ba`.`id` DESC SEPARATOR '\0'),
      '\0',
      1
    ) AS `website_url`,
    SUBSTRING_INDEX(
      GROUP_CONCAT(NULLIF(TRIM(`ba`.`instagram_url`), '') ORDER BY `ba`.`reviewed_at` DESC, `ba`.`id` DESC SEPARATOR '\0'),
      '\0',
      1
    ) AS `instagram_url`,
    SUBSTRING_INDEX(
      GROUP_CONCAT(NULLIF(TRIM(`ba`.`telegram_url`), '') ORDER BY `ba`.`reviewed_at` DESC, `ba`.`id` DESC SEPARATOR '\0'),
      '\0',
      1
    ) AS `telegram_url`,
    SUBSTRING_INDEX(
      GROUP_CONCAT(NULLIF(TRIM(`ba`.`whatsapp_phone`), '') ORDER BY `ba`.`reviewed_at` DESC, `ba`.`id` DESC SEPARATOR '\0'),
      '\0',
      1
    ) AS `whatsapp_phone`
  FROM `business_applications` AS `ba`
  WHERE `ba`.`status` = 'APPROVED'
    AND `ba`.`business_id` IS NOT NULL
    AND `ba`.`deleted_at` IS NULL
  GROUP BY `ba`.`business_id`
) AS `src` ON `src`.`business_id` = `bp`.`id`
SET
  `bp`.`website_url` = COALESCE(NULLIF(TRIM(`bp`.`website_url`), ''), `src`.`website_url`),
  `bp`.`instagram_url` = COALESCE(NULLIF(TRIM(`bp`.`instagram_url`), ''), `src`.`instagram_url`),
  `bp`.`telegram_url` = COALESCE(NULLIF(TRIM(`bp`.`telegram_url`), ''), `src`.`telegram_url`),
  `bp`.`whatsapp_phone` = COALESCE(NULLIF(TRIM(`bp`.`whatsapp_phone`), ''), `src`.`whatsapp_phone`);
