import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);

const ALTERS = [
  "ALTER TABLE videos MODIFY COLUMN arvan_channel_id VARCHAR(128) NOT NULL",
  "ALTER TABLE videos MODIFY COLUMN arvan_file_id VARCHAR(255) NULL",
  "ALTER TABLE videos MODIFY COLUMN arvan_video_id VARCHAR(128) NULL",
];

async function run() {
  for (const sql of ALTERS) {
    await pool.query(sql);
    console.log(`ok: ${sql}`);
  }
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Altering videos table failed:", error);
    await pool.end();
    process.exit(1);
  });
