import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);

const statements: Array<{ label: string; sql: string }> = [
  {
    label: "podcast_groups table",
    sql: `CREATE TABLE IF NOT EXISTS \`podcast_groups\` (
      \`id\` int unsigned NOT NULL AUTO_INCREMENT,
      \`title\` varchar(255) NOT NULL,
      \`slug\` varchar(255) NOT NULL,
      \`description\` text,
      \`cover_image_path\` varchar(512),
      \`sort_order\` int NOT NULL DEFAULT 0,
      \`is_active\` boolean NOT NULL DEFAULT true,
      \`created_at\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updated_at\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      \`deleted_at\` timestamp(3) NULL,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uk_podcast_groups_slug\` (\`slug\`),
      KEY \`ix_podcast_groups_active_sort\` (\`is_active\`, \`sort_order\`)
    )`,
  },
  {
    label: "podcast_group_id column",
    sql: "ALTER TABLE `articles` ADD `podcast_group_id` int unsigned NULL AFTER `episode_number`",
  },
  {
    label: "podcast_group index",
    sql: "CREATE INDEX `ix_articles_podcast_group` ON `articles` (`podcast_group_id`)",
  },
  {
    label: "podcast_group foreign key",
    sql: "ALTER TABLE `articles` ADD CONSTRAINT `articles_podcast_group_id_podcast_groups_id_fk` FOREIGN KEY (`podcast_group_id`) REFERENCES `podcast_groups`(`id`) ON DELETE SET NULL ON UPDATE CASCADE",
  },
];

try {
  for (const statement of statements) {
    try {
      await pool.query(statement.sql);
      console.log(`Applied: ${statement.label}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (
        message.includes("Duplicate column") ||
        message.includes("already exists") ||
        message.includes("Duplicate key name") ||
        message.includes("Duplicate foreign key")
      ) {
        console.log(`Skipped (exists): ${statement.label}`);
        continue;
      }
      throw error;
    }
  }
} finally {
  await pool.end();
}
