import mysql from "mysql2/promise";

function resolveDatabaseUrl(): string {
  const fromEnv = (process.env.DATABASE_URL || "").replace(/\?schema=.*$/, "").trim();
  if (fromEnv) return fromEnv;

  const host = process.env.DATABASE_HOST || "localhost";
  const port = process.env.DATABASE_PORT || "3306";
  const user = process.env.DATABASE_USERNAME || "";
  const password = process.env.DATABASE_PASSWORD || "";
  const name = process.env.DATABASE_NAME || "";

  if (!user || !name) {
    throw new Error(
      "DATABASE_URL is empty and DATABASE_USERNAME/DATABASE_NAME are missing. Set DATABASE_URL (or host credentials) in .env",
    );
  }

  const auth = password
    ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}`
    : encodeURIComponent(user);
  return `mysql://${auth}@${host}:${port}/${name}`;
}

const run = async () => {
  const url = resolveDatabaseUrl();
  console.log(`Connecting… (${url.replace(/:[^:@/]+@/, ":***@")})`);
  const conn = await mysql.createConnection(url);

  const [existingRows] = await conn.query<Array<{ COLUMN_NAME: string }>>(
    `
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'tags'
    `,
  );

  const existing = new Set(existingRows.map((row) => row.COLUMN_NAME));

  if (!existing.has("display_style")) {
    await conn.query(`
      ALTER TABLE tags
      ADD COLUMN display_style ENUM('AUTO','BOLD','NORMAL','BANNER') NOT NULL DEFAULT 'AUTO'
      AFTER scope
    `);
    console.log("added display_style");
  }

  if (!existing.has("is_bold")) {
    await conn.query(`
      ALTER TABLE tags
      ADD COLUMN is_bold boolean NOT NULL DEFAULT false
      AFTER display_style
    `);
    console.log("added is_bold");
  }

  if (!existing.has("sort_order")) {
    await conn.query(`
      ALTER TABLE tags
      ADD COLUMN sort_order int NOT NULL DEFAULT 0
      AFTER is_bold
    `);
    console.log("added sort_order");
  }

  // Keep is_bold in sync with display_style for existing rows
  await conn.query(`UPDATE tags SET is_bold = 1 WHERE display_style = 'BOLD'`);
  await conn.query(`UPDATE tags SET display_style = 'BOLD' WHERE is_bold = 1 AND display_style = 'AUTO'`);

  const [indexRows] = await conn.query<Array<{ INDEX_NAME: string }>>(
    `
      SELECT INDEX_NAME
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'tags'
        AND INDEX_NAME = 'ix_tags_scope_sort'
    `,
  );

  if (indexRows.length === 0) {
    await conn.query(`CREATE INDEX ix_tags_scope_sort ON tags (scope, sort_order)`);
    console.log("added ix_tags_scope_sort");
  }

  const [cols] = await conn.query(
    `
      SELECT COLUMN_NAME, COLUMN_TYPE, COLUMN_DEFAULT
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'tags'
        AND COLUMN_NAME IN ('display_style', 'is_bold', 'sort_order')
      ORDER BY COLUMN_NAME
    `,
  );

  console.log(cols);
  await conn.end();
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
