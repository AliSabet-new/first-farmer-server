import mysql from "mysql2/promise";

const run = async () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const conn = await mysql.createConnection(url);
  const [result] = await conn.query<{ affectedRows: number }>(
    `UPDATE articles
     SET approval_status = 'APPROVED'
     WHERE approval_status <> 'APPROVED'
       AND deleted_at IS NULL`,
  );

  console.log(`Auto-approved articles: ${result.affectedRows ?? 0} rows updated`);
  await conn.end();
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
