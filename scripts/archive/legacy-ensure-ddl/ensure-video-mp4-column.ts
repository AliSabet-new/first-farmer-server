import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);

async function run() {
  const [columns] = await pool.query<mysql.RowDataPacket[]>(
    "SHOW COLUMNS FROM videos LIKE 'mp4_url'",
  );

  if (columns.length === 0) {
    await pool.query("ALTER TABLE videos ADD COLUMN mp4_url VARCHAR(1024) NULL AFTER hls_url");
    console.log("ok: added videos.mp4_url");
  } else {
    console.log("skip: videos.mp4_url already exists");
  }
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("ensure-video-mp4-column failed:", error);
    await pool.end();
    process.exit(1);
  });
