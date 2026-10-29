import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);

const columns: Array<{ sql: string; label: string }> = [
  {
    label: "audio_path",
    sql: "ALTER TABLE `articles` ADD `audio_path` varchar(512) NULL AFTER `cover_image_path`",
  },
  {
    label: "video_public_id",
    sql: "ALTER TABLE `articles` ADD `video_public_id` varchar(64) NULL AFTER `audio_path`",
  },
  {
    label: "duration_seconds",
    sql: "ALTER TABLE `articles` ADD `duration_seconds` int unsigned NULL AFTER `video_public_id`",
  },
  {
    label: "episode_number",
    sql: "ALTER TABLE `articles` ADD `episode_number` int unsigned NULL AFTER `duration_seconds`",
  },
  {
    label: "host_name",
    sql: "ALTER TABLE `articles` ADD `host_name` varchar(255) NULL AFTER `episode_number`",
  },
  {
    label: "guest_name",
    sql: "ALTER TABLE `articles` ADD `guest_name` varchar(255) NULL AFTER `host_name`",
  },
  {
    label: "guest_title",
    sql: "ALTER TABLE `articles` ADD `guest_title` varchar(512) NULL AFTER `guest_name`",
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
