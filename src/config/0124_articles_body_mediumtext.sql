-- Allow long blog/article HTML bodies (beyond MySQL TEXT 64KB).
ALTER TABLE `articles`
  MODIFY COLUMN `body` MEDIUMTEXT NULL;
