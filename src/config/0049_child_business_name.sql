ALTER TABLE `product_business_profiles`
  ADD COLUMN `name` varchar(200) NOT NULL DEFAULT '';
--> statement-breakpoint

ALTER TABLE `product_business_profiles`
  ADD COLUMN `description` text;
--> statement-breakpoint

ALTER TABLE `inputs_business_profiles`
  ADD COLUMN `name` varchar(200) NOT NULL DEFAULT '';
--> statement-breakpoint

ALTER TABLE `inputs_business_profiles`
  ADD COLUMN `description` text;
--> statement-breakpoint

UPDATE `product_business_profiles` AS `p`
INNER JOIN `business_profiles` AS `b` ON `b`.`id` = `p`.`business_id`
SET `p`.`name` = `b`.`name`
WHERE `p`.`name` = '';
--> statement-breakpoint

UPDATE `inputs_business_profiles` AS `p`
INNER JOIN `business_profiles` AS `b` ON `b`.`id` = `p`.`business_id`
SET `p`.`name` = `b`.`name`
WHERE `p`.`name` = '';
--> statement-breakpoint

UPDATE `product_business_profiles` AS `p`
INNER JOIN `business_profiles` AS `b` ON `b`.`id` = `p`.`business_id`
INNER JOIN `business_applications` AS `a`
  ON `a`.`user_id` = `b`.`owner_user_id`
  AND `a`.`kind` = 'PRODUCT'
  AND `a`.`status` = 'APPROVED'
  AND `a`.`deleted_at` IS NULL
SET `p`.`name` = `a`.`display_name`,
    `p`.`description` = COALESCE(`a`.`description`, `p`.`description`);
--> statement-breakpoint

UPDATE `inputs_business_profiles` AS `p`
INNER JOIN `business_profiles` AS `b` ON `b`.`id` = `p`.`business_id`
INNER JOIN `business_applications` AS `a`
  ON `a`.`user_id` = `b`.`owner_user_id`
  AND `a`.`kind` = 'INPUTS'
  AND `a`.`status` = 'APPROVED'
  AND `a`.`deleted_at` IS NULL
SET `p`.`name` = `a`.`display_name`,
    `p`.`description` = COALESCE(`a`.`description`, `p`.`description`);
--> statement-breakpoint

ALTER TABLE `product_business_profiles`
  MODIFY `name` varchar(200) NOT NULL;
--> statement-breakpoint

ALTER TABLE `inputs_business_profiles`
  MODIFY `name` varchar(200) NOT NULL;
