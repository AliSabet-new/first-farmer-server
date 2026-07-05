ALTER TABLE `articles` ADD `blog_priority` tinyint unsigned NULL AFTER `view_count`;
CREATE INDEX `ix_articles_blog_priority` ON `articles` (`blog_priority`);
