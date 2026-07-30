CREATE TABLE `supplier_products` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`business_id` bigint unsigned NOT NULL,
	`category_id` int unsigned,
	`catalog_product_id` int unsigned,
	`title` varchar(255) NOT NULL,
	`description` text,
	`unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NOT NULL DEFAULT 'TON',
	`min_order_qty` decimal(15,2),
	`capacity_notes` text,
	`capacity_amount` decimal(15,2),
	`capacity_unit` enum('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON'),
	`capacity_period` enum('DAY','WEEK','MONTH','YEAR'),
	`seasonality_notes` text,
	`packaging_notes` text,
	`status` enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
	`published_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `supplier_products_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `supplier_product_media` (
	`id` bigint unsigned AUTO_INCREMENT NOT NULL,
	`supplier_product_id` bigint unsigned NOT NULL,
	`file_path` varchar(512) NOT NULL,
	`media_kind` enum('IMAGE','VIDEO','AUDIO','DOCUMENT') NOT NULL DEFAULT 'IMAGE',
	`sort_order` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`deleted_at` timestamp(3),
	CONSTRAINT `supplier_product_media_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `marketplace_proposals`
	ADD COLUMN `supplier_product_id` bigint unsigned AFTER `business_id`;
--> statement-breakpoint
ALTER TABLE `supplier_products`
	ADD CONSTRAINT `fk_supplier_products_business`
	FOREIGN KEY (`business_id`) REFERENCES `business_profiles`(`id`)
	ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `supplier_products`
	ADD CONSTRAINT `fk_supplier_products_category`
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`)
	ON DELETE set null ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `supplier_products`
	ADD CONSTRAINT `fk_supplier_products_catalog`
	FOREIGN KEY (`catalog_product_id`) REFERENCES `catalog_products`(`id`)
	ON DELETE set null ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `supplier_product_media`
	ADD CONSTRAINT `fk_supplier_product_media_product`
	FOREIGN KEY (`supplier_product_id`) REFERENCES `supplier_products`(`id`)
	ON DELETE cascade ON UPDATE cascade;
--> statement-breakpoint
ALTER TABLE `marketplace_proposals`
	ADD CONSTRAINT `fk_mkt_prop_supplier_product`
	FOREIGN KEY (`supplier_product_id`) REFERENCES `supplier_products`(`id`)
	ON DELETE set null ON UPDATE cascade;
--> statement-breakpoint
CREATE INDEX `ix_supplier_products_business` ON `supplier_products` (`business_id`,`status`,`deleted_at`);
--> statement-breakpoint
CREATE INDEX `ix_supplier_products_category` ON `supplier_products` (`category_id`,`status`,`deleted_at`);
--> statement-breakpoint
CREATE INDEX `ix_supplier_products_catalog` ON `supplier_products` (`catalog_product_id`,`status`,`deleted_at`);
--> statement-breakpoint
CREATE INDEX `ix_supplier_products_published` ON `supplier_products` (`status`,`published_at`);
--> statement-breakpoint
CREATE INDEX `ix_supplier_product_media_sort` ON `supplier_product_media` (`supplier_product_id`,`sort_order`);
--> statement-breakpoint
CREATE INDEX `ix_mkt_prop_supplier_product` ON `marketplace_proposals` (`supplier_product_id`);
--> statement-breakpoint
INSERT INTO `supplier_products` (
	`business_id`,
	`catalog_product_id`,
	`title`,
	`description`,
	`unit`,
	`min_order_qty`,
	`capacity_amount`,
	`capacity_unit`,
	`status`,
	`created_at`,
	`updated_at`,
	`deleted_at`
)
SELECT
	po.`business_id`,
	po.`catalog_product_id`,
	COALESCE(po.`title`, cp.`name`, 'محصول تامین‌کننده'),
	COALESCE(po.`description`, cp.`description`),
	po.`unit`,
	po.`min_order_qty`,
	po.`quantity_available`,
	po.`unit`,
	po.`status`,
	po.`created_at`,
	po.`updated_at`,
	po.`deleted_at`
FROM `product_offers` po
LEFT JOIN `catalog_products` cp ON cp.`id` = po.`catalog_product_id`;
--> statement-breakpoint
UPDATE `marketplace_proposals` mp
INNER JOIN `marketplace_requests` mr ON mr.`id` = mp.`request_id`
INNER JOIN `supplier_products` sp
	ON sp.`business_id` = mp.`business_id`
	AND sp.`catalog_product_id` = mr.`catalog_product_id`
	AND sp.`deleted_at` IS NULL
SET mp.`supplier_product_id` = sp.`id`
WHERE mp.`supplier_product_id` IS NULL
	AND mr.`catalog_product_id` IS NOT NULL;
