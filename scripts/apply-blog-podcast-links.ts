import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);

const columns: Array<{ sql: string; label: string }> = [
  {
    label: "previous_episode_id",
    sql: "ALTER TABLE `articles` ADD `previous_episode_id` bigint unsigned NULL AFTER `episode_number`",
  },
  {
    label: "next_episode_id",
    sql: "ALTER TABLE `articles` ADD `next_episode_id` bigint unsigned NULL AFTER `previous_episode_id`",
  },
];

try {
  for (const column of columns) {
    try {
      await pool.query(column.sql);
      console.log(`Added ${column.label} column.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes("Duplicate column")) throw error;
      console.log(`${column.label} column already exists.`);
    }
  }
} finally {
  await pool.end();
}
