import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);

try {
  await pool.query(
    "ALTER TABLE `categories` MODIFY `domain` enum('CLASSIFIED','ARTICLE','BLOG','FEED','EQUIPMENT','MARKET_PRICE','CORE') NOT NULL DEFAULT 'CORE'",
  );
  console.log("Applied BLOG domain to categories.");
} finally {
  await pool.end();
}
