-- Refresh Persian labels for admin departments / permissions catalog.

UPDATE `admin_departments` SET `label_fa` = 'عمومی' WHERE `slug` = 'general';
--> statement-breakpoint
UPDATE `admin_departments` SET `label_fa` = 'وبلاگ و پادکست' WHERE `slug` = 'blog';
--> statement-breakpoint
UPDATE `admin_departments` SET `label_fa` = 'آگهی و محصولات' WHERE `slug` = 'listings';
--> statement-breakpoint
UPDATE `admin_departments` SET `label_fa` = 'تأمین و خدمات' WHERE `slug` = 'supply';
--> statement-breakpoint
UPDATE `admin_departments` SET `label_fa` = 'رسانه و بازار' WHERE `slug` = 'content';
--> statement-breakpoint
UPDATE `admin_departments` SET `label_fa` = 'پشتیبانی و نظارت' WHERE `slug` = 'support';
--> statement-breakpoint
UPDATE `admin_departments` SET `label_fa` = 'پیام‌رسانی' WHERE `slug` = 'communications';
--> statement-breakpoint
UPDATE `admin_departments` SET `label_fa` = 'تنظیمات و کاربران' WHERE `slug` = 'platform';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'داشبورد' WHERE `slug` = 'dashboard';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'اعلان‌ها' WHERE `slug` = 'notifications';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'مقالات' WHERE `slug` = 'articles';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'گروه‌های پادکست' WHERE `slug` = 'podcast-groups';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'برچسب‌ها' WHERE `slug` = 'tags';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'آگهی‌ها' WHERE `slug` = 'classified-listings';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'محصولات' WHERE `slug` = 'owner-products';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'تبلیغات و ارتقاء' WHERE `slug` = 'promotions';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'برچسب فروش ویژه' WHERE `slug` = 'promotion-style-badges';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'دسته‌بندی‌ها' WHERE `slug` = 'categories';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'پروفایل تأمین‌کنندگان' WHERE `slug` = 'businesses';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'درخواست عضویت تأمین‌کننده' WHERE `slug` = 'business-applications';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'بازار عمده محصول' WHERE `slug` = 'product-supply';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'بازار عمده نهاده' WHERE `slug` = 'inputs-supply';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'بازار عمده تجهیزات' WHERE `slug` = 'equipment-supply';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'اعتبار تأمین‌کننده' WHERE `slug` = 'supplier-trust-verifications';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'پروفایل خدمات‌دهندگان' WHERE `slug` = 'service-profiles';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'درخواست عضویت خدمات' WHERE `slug` = 'service-applications';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'درخواست‌های خدمات' WHERE `slug` = 'service-providers';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'اعتبار خدمات‌دهنده' WHERE `slug` = 'service-trust-verifications';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'رویدادها' WHERE `slug` = 'events';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'ویدیوها' WHERE `slug` = 'videos';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'قیمت بازار' WHERE `slug` = 'market-prices';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'گزارش کاربران و ثبت‌ها' WHERE `slug` = 'crm';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'تیکت‌ها' WHERE `slug` = 'tickets';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'گزارش‌ها' WHERE `slug` = 'reports';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'نظرات' WHERE `slug` = 'reviews';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'ارسال پیامک' WHERE `slug` = 'sms-broadcast';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'اعلان مرورگر' WHERE `slug` = 'web-push';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'کاربران' WHERE `slug` = 'users';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'شماره‌های ممنوع' WHERE `slug` = 'blocked-phones';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'تنظیمات پلتفرم' WHERE `slug` = 'platform-settings';
--> statement-breakpoint
UPDATE `admin_permissions` SET `label_fa` = 'مالی و حسابداری' WHERE `slug` = 'billing';
