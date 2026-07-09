import mysql from "mysql2/promise";

const run = async () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const conn = await mysql.createConnection(url);

  const [existingRows] = await conn.query<
    Array<{ COLUMN_NAME: string }>
  >(
    `
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
    `,
  );

  const existing = new Set(existingRows.map((row) => row.COLUMN_NAME));

  if (!existing.has("is_banned")) {
    await conn.query(
      "ALTER TABLE users ADD COLUMN is_banned boolean NOT NULL DEFAULT false",
    );
  }
  if (!existing.has("ban_reason")) {
    await conn.query("ALTER TABLE users ADD COLUMN ban_reason text NULL");
  }
  if (!existing.has("ban_expiry")) {
    await conn.query(
      "ALTER TABLE users ADD COLUMN ban_expiry timestamp(3) NULL",
    );
  }
  if (!existing.has("banned_at")) {
    await conn.query("ALTER TABLE users ADD COLUMN banned_at timestamp(3) NULL");
  }

  const [rows] = await conn.query(
    `
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'users'
        AND COLUMN_NAME IN ('is_banned', 'ban_reason', 'ban_expiry', 'banned_at')
      ORDER BY COLUMN_NAME
    `,
  );

  console.log(rows);
  await conn.end();
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

