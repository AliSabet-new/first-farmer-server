-- Normalized admin department / permission catalog + STAFF grants (FK).

CREATE TABLE IF NOT EXISTS `admin_departments` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `slug` varchar(64) NOT NULL,
  `label_fa` varchar(120) NOT NULL,
  `sort_order` int unsigned NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_admin_departments_slug` (`slug`),
  KEY `ix_admin_departments_sort` (`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `admin_permissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `department_id` bigint unsigned NOT NULL,
  `slug` varchar(64) NOT NULL,
  `label_fa` varchar(120) NOT NULL,
  `sort_order` int unsigned NOT NULL DEFAULT 0,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `deleted_at` timestamp(3) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_admin_permissions_slug` (`slug`),
  KEY `ix_admin_permissions_department` (`department_id`, `sort_order`),
  CONSTRAINT `admin_permissions_department_id_fk`
    FOREIGN KEY (`department_id`) REFERENCES `admin_departments` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `admin_staff_permissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `permission_id` bigint unsigned NOT NULL,
  `granted_by_user_id` bigint unsigned NULL,
  `created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_admin_staff_permissions_user_perm` (`user_id`, `permission_id`),
  KEY `ix_admin_staff_permissions_user` (`user_id`),
  KEY `ix_admin_staff_permissions_permission` (`permission_id`),
  CONSTRAINT `admin_staff_permissions_user_id_fk`
    FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `admin_staff_permissions_permission_id_fk`
    FOREIGN KEY (`permission_id`) REFERENCES `admin_permissions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `admin_staff_permissions_granted_by_user_id_fk`
    FOREIGN KEY (`granted_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
--> statement-breakpoint
INSERT INTO `admin_departments` (`id`, `slug`, `label_fa`, `sort_order`) VALUES
  (1, 'general', 'عمومی', 10),
  (2, 'blog', 'وبلاگ و پادکست', 20),
  (3, 'listings', 'آگهی و محصولات', 30),
  (4, 'supply', 'تأمین و خدمات', 40),
  (5, 'content', 'رسانه و بازار', 50),
  (6, 'support', 'پشتیبانی و نظارت', 60),
  (7, 'communications', 'پیام‌رسانی', 70),
  (8, 'platform', 'تنظیمات و کاربران', 80)
ON DUPLICATE KEY UPDATE
  `label_fa` = VALUES(`label_fa`),
  `sort_order` = VALUES(`sort_order`);
--> statement-breakpoint
INSERT INTO `admin_permissions` (`id`, `department_id`, `slug`, `label_fa`, `sort_order`) VALUES
  (1, 1, 'dashboard', 'داشبورد', 10),
  (2, 1, 'notifications', 'اعلان‌ها', 20),
  (3, 2, 'articles', 'مقالات', 10),
  (4, 2, 'podcast-groups', 'گروه‌های پادکست', 20),
  (5, 2, 'tags', 'برچسب‌ها', 30),
  (6, 3, 'classified-listings', 'آگهی‌ها', 10),
  (7, 3, 'owner-products', 'محصولات', 20),
  (8, 3, 'promotions', 'تبلیغات و ارتقاء', 30),
  (9, 3, 'promotion-style-badges', 'برچسب فروش ویژه', 40),
  (10, 3, 'categories', 'دسته‌بندی‌ها', 50),
  (11, 4, 'businesses', 'پروفایل تأمین‌کنندگان', 10),
  (12, 4, 'business-applications', 'درخواست عضویت تأمین‌کننده', 20),
  (13, 4, 'product-supply', 'بازار عمده محصول', 30),
  (14, 4, 'inputs-supply', 'بازار عمده نهاده', 40),
  (15, 4, 'equipment-supply', 'بازار عمده تجهیزات', 50),
  (16, 4, 'supplier-trust-verifications', 'اعتبار تأمین‌کننده', 60),
  (17, 4, 'service-profiles', 'پروفایل خدمات‌دهندگان', 70),
  (18, 4, 'service-applications', 'درخواست عضویت خدمات', 80),
  (19, 4, 'service-providers', 'درخواست‌های خدمات', 90),
  (20, 4, 'service-trust-verifications', 'اعتبار خدمات‌دهنده', 100),
  (21, 5, 'events', 'رویدادها', 10),
  (22, 5, 'videos', 'ویدیوها', 20),
  (23, 5, 'market-prices', 'قیمت بازار', 30),
  (24, 6, 'crm', 'گزارش کاربران و ثبت‌ها', 10),
  (25, 6, 'tickets', 'تیکت‌ها', 20),
  (26, 6, 'reports', 'گزارش‌ها', 30),
  (27, 6, 'reviews', 'نظرات', 40),
  (28, 7, 'sms-broadcast', 'ارسال پیامک', 10),
  (29, 7, 'web-push', 'اعلان مرورگر', 20),
  (30, 8, 'users', 'کاربران', 10),
  (31, 8, 'blocked-phones', 'شماره‌های ممنوع', 20),
  (32, 8, 'platform-settings', 'تنظیمات پلتفرم', 30),
  (33, 8, 'billing', 'مالی و حسابداری', 40)
ON DUPLICATE KEY UPDATE
  `department_id` = VALUES(`department_id`),
  `label_fa` = VALUES(`label_fa`),
  `sort_order` = VALUES(`sort_order`);
--> statement-breakpoint
ALTER TABLE `users`
  MODIFY COLUMN `role` enum(
    'SUPER_ADMIN',
    'ADMIN',
    'ADMIN_BLOG',
    'ADMIN_LISTINGS',
    'ADMIN_SUPPLY',
    'STAFF',
    'SELLER',
    'CUSTOMER',
    'VERIFIED_CUSTOMER',
    'SERVICE_PROVIDER'
  ) NOT NULL DEFAULT 'CUSTOMER';
--> statement-breakpoint
INSERT INTO `admin_staff_permissions` (`user_id`, `permission_id`, `granted_by_user_id`)
SELECT u.id, p.id, NULL
FROM `users` u
INNER JOIN `admin_permissions` p ON p.slug IN ('dashboard', 'articles', 'podcast-groups', 'tags')
WHERE u.role = 'ADMIN_BLOG'
ON DUPLICATE KEY UPDATE `permission_id` = VALUES(`permission_id`);
--> statement-breakpoint
INSERT INTO `admin_staff_permissions` (`user_id`, `permission_id`, `granted_by_user_id`)
SELECT u.id, p.id, NULL
FROM `users` u
INNER JOIN `admin_permissions` p ON p.slug IN (
  'dashboard', 'classified-listings', 'owner-products', 'promotions', 'promotion-style-badges', 'categories'
)
WHERE u.role = 'ADMIN_LISTINGS'
ON DUPLICATE KEY UPDATE `permission_id` = VALUES(`permission_id`);
--> statement-breakpoint
INSERT INTO `admin_staff_permissions` (`user_id`, `permission_id`, `granted_by_user_id`)
SELECT u.id, p.id, NULL
FROM `users` u
INNER JOIN `admin_permissions` p ON p.slug IN (
  'dashboard', 'businesses', 'business-applications', 'product-supply', 'inputs-supply', 'equipment-supply',
  'supplier-trust-verifications', 'service-profiles', 'service-applications', 'service-providers',
  'service-trust-verifications'
)
WHERE u.role = 'ADMIN_SUPPLY'
ON DUPLICATE KEY UPDATE `permission_id` = VALUES(`permission_id`);
--> statement-breakpoint
UPDATE `users`
SET `role` = 'STAFF'
WHERE `role` IN ('ADMIN_BLOG', 'ADMIN_LISTINGS', 'ADMIN_SUPPLY');
--> statement-breakpoint
ALTER TABLE `users`
  MODIFY COLUMN `role` enum(
    'SUPER_ADMIN',
    'ADMIN',
    'STAFF',
    'SELLER',
    'CUSTOMER',
    'VERIFIED_CUSTOMER',
    'SERVICE_PROVIDER'
  ) NOT NULL DEFAULT 'CUSTOMER';
