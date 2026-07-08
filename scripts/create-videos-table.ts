import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);

/**
 * Idempotent creation of the `videos` table used by the Arvan Cloud VOD
 * integration. Kept as a standalone script (mirrors the seed scripts) so it can
 * run without a full drizzle-kit migration cycle.
 */
const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS videos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(255) NULL,
  entity_type ENUM('NONE','CLASSIFIED','OWNER_PRODUCT') NOT NULL DEFAULT 'NONE',
  entity_id BIGINT UNSIGNED NULL,
  status ENUM('pending_upload','uploading','converting','ready','failed') NOT NULL DEFAULT 'pending_upload',
  upload_token CHAR(36) NOT NULL,
  arvan_channel_id VARCHAR(128) NOT NULL,
  arvan_file_id VARCHAR(255) NULL,
  arvan_video_id VARCHAR(128) NULL,
  arvan_upload_url VARCHAR(1024) NULL,
  player_url VARCHAR(1024) NULL,
  hls_url VARCHAR(1024) NULL,
  thumbnail_url VARCHAR(1024) NULL,
  duration_sec INT UNSIGNED NULL,
  size_bytes BIGINT UNSIGNED NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  deleted_at TIMESTAMP(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_videos_public_id (public_id),
  UNIQUE KEY uk_videos_upload_token (upload_token),
  KEY ix_videos_user_id (user_id),
  KEY ix_videos_entity (entity_type, entity_id),
  KEY ix_videos_status (status),
  KEY ix_videos_arvan_video_id (arvan_video_id),
  KEY ix_videos_created_at (created_at),
  CONSTRAINT fk_videos_user_id FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
`;

async function run() {
  await pool.query(CREATE_TABLE_SQL);
  console.log("videos table is ready.");
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Creating videos table failed:", error);
    await pool.end();
    process.exit(1);
  });
