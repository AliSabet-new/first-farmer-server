ALTER TABLE `articles` DROP FOREIGN KEY `articles_category_id_categories_id_fk`;--> statement-breakpoint
DROP INDEX `ix_articles_category_id` ON `articles`;--> statement-breakpoint
ALTER TABLE `articles` DROP COLUMN `category_id`;--> statement-breakpoint
DELETE FROM `categories` WHERE `domain` = 'ARTICLE';--> statement-breakpoint
ALTER TABLE `categories` MODIFY COLUMN `domain` ENUM('CLASSIFIED', 'OWNER_PRODUCT', 'EVENT') NOT NULL DEFAULT 'CLASSIFIED';
