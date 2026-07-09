import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);

const TABLES = ["classified_listings", "owner_product_registrations"] as const;

async function run() {
  for (const table of TABLES) {
    const [columns] = await pool.query<mysql.RowDataPacket[]>(
      `SHOW COLUMNS FROM ${table} LIKE 'approval_reject_reason'`,
    );

    if (columns.length === 0) {
      await pool.query(
        `ALTER TABLE ${table} ADD COLUMN approval_reject_reason TEXT NULL AFTER approval_status`,
      );
      console.log(`ok: added ${table}.approval_reject_reason`);
    } else {
      console.log(`skip: ${table}.approval_reject_reason already exists`);
    }
  }
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("ensure-listing-reject-reason failed:", error);
    await pool.end();
    process.exit(1);
  });
