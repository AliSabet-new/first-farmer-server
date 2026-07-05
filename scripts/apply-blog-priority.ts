import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);

try {
  await pool.query("ALTER TABLE `articles` ADD `blog_priority` tinyint unsigned NULL AFTER `view_count`");
  console.log("Added blog_priority column.");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (!message.includes("Duplicate column")) throw error;
  console.log("blog_priority column already exists.");
}

try {
  await pool.query("CREATE INDEX `ix_articles_blog_priority` ON `articles` (`blog_priority`)");
  console.log("Added blog_priority index.");
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (!message.includes("Duplicate key name")) throw error;
  console.log("blog_priority index already exists.");
} finally {
  await pool.end();
}
