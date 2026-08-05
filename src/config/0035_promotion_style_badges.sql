CREATE TABLE `promotion_style_badges` (
  `id` int unsigned AUTO_INCREMENT NOT NULL,
  `slug` varchar(64) NOT NULL,
  `label` varchar(255) NOT NULL,
  `icon_key` varchar(64) NOT NULL DEFAULT 'Star',
  `class_name` varchar(255) NOT NULL DEFAULT 'bg-purple-700 text-white',
  `sort_order` int NOT NULL DEFAULT 0,
  `is_active` boolean NOT NULL DEFAULT true,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  CONSTRAINT `promotion_style_badges_id` PRIMARY KEY(`id`),
  CONSTRAINT `uk_promotion_style_badges_slug` UNIQUE(`slug`)
);
--> statement-breakpoint
INSERT INTO `promotion_style_badges` (`slug`, `label`, `icon_key`, `class_name`, `sort_order`, `is_active`)
VALUES
  ('TODAY_SPECIAL', 'فرصت ویژه امروز', 'Flame', 'bg-red-600 text-white', 0, true),
  ('EXPORT', 'صادراتی', 'Globe2', 'bg-blue-700 text-white', 1, true),
  ('FEATURED', 'منتخب', 'Star', 'bg-purple-700 text-white', 2, true);
--> statement-breakpoint
ALTER TABLE `owner_product_registrations`
  MODIFY COLUMN `promotion_style_badge` varchar(64) NULL;
--> statement-breakpoint
ALTER TABLE `classified_listings`
  MODIFY COLUMN `promotion_style_badge` varchar(64) NULL;
