import mysql from "mysql2/promise";

const TARGET_ENUM = "'CLASSIFIED','OWNER_PRODUCT','ARTICLE','EVENT'";

const run = async () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const conn = await mysql.createConnection(url);

  // Move old values to supported domains before tightening enum.
  await conn.query(
    `
      UPDATE categories
      SET domain = 'ARTICLE'
      WHERE domain IN ('BLOG', 'FEED', 'MARKET_PRICE')
    `,
  );

  await conn.query(
    `
      UPDATE categories
      SET domain = 'CLASSIFIED'
      WHERE domain IN ('EQUIPMENT', 'CORE')
    `,
  );

  await conn.query(
    `
      ALTER TABLE categories
      MODIFY COLUMN domain ENUM(${TARGET_ENUM}) NOT NULL DEFAULT 'CLASSIFIED'
    `,
  );

  const [rows] = await conn.query<
    Array<{ COLUMN_TYPE: string; COLUMN_DEFAULT: string | null }>
  >(
    `
      SELECT COLUMN_TYPE, COLUMN_DEFAULT
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'categories'
        AND COLUMN_NAME = 'domain'
    `,
  );

  console.log(rows);
  await conn.end();
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});

