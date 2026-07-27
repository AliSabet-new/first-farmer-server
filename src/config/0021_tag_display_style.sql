ALTER TABLE `tags`
  ADD COLUMN `display_style` ENUM('AUTO','BOLD','NORMAL','BANNER') NOT NULL DEFAULT 'AUTO' AFTER `scope`;
--> statement-breakpoint
ALTER TABLE `tags`
  ADD COLUMN `is_bold` boolean NOT NULL DEFAULT false AFTER `display_style`;
--> statement-breakpoint
ALTER TABLE `tags`
  ADD COLUMN `sort_order` int NOT NULL DEFAULT 0 AFTER `is_bold`;
--> statement-breakpoint
CREATE INDEX `ix_tags_scope_sort` ON `tags` (`scope`, `sort_order`);
