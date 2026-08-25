import mysql from "mysql2/promise";

const CATEGORY_ENUM = "'CLASSIFIED','OWNER_PRODUCT','EVENT'";

const run = async () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const conn = await mysql.createConnection(url);

  const [articleCols] = await conn.query<Array<{ COLUMN_NAME: string }>>(
    `
      SELECT COLUMN_NAME
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'articles'
        AND COLUMN_NAME = 'category_id'
    `,
  );

  if (articleCols.length > 0) {
    const [fks] = await conn.query<Array<{ CONSTRAINT_NAME: string }>>(
      `
        SELECT CONSTRAINT_NAME
        FROM information_schema.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'articles'
          AND COLUMN_NAME = 'category_id'
          AND REFERENCED_TABLE_NAME IS NOT NULL
      `,
    );

    for (const fk of fks) {
      await conn.query(`ALTER TABLE articles DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\``);
    }

    const [indexes] = await conn.query<Array<{ INDEX_NAME: string }>>(
      `
        SELECT INDEX_NAME
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'articles'
          AND COLUMN_NAME = 'category_id'
          AND INDEX_NAME != 'PRIMARY'
      `,
    );

    for (const index of indexes) {
      await conn.query(`DROP INDEX \`${index.INDEX_NAME}\` ON articles`);
    }

    await conn.query(`ALTER TABLE articles DROP COLUMN category_id`);
    console.log("Dropped articles.category_id");
  } else {
    console.log("articles.category_id already removed");
  }

  await conn.query(`DELETE FROM categories WHERE domain = 'ARTICLE'`);

  await conn.query(
    `
      ALTER TABLE categories
      MODIFY COLUMN domain ENUM(${CATEGORY_ENUM}) NOT NULL DEFAULT 'CLASSIFIED'
    `,
  );

  const [rows] = await conn.query<Array<{ COLUMN_TYPE: string }>>(
    `
      SELECT COLUMN_TYPE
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
