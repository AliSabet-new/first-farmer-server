import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);

const TABLES = ["product_supply_requests", "inputs_supply_requests"] as const;
const COLUMNS = [
  { name: "requester_deleted_at", sql: "TIMESTAMP(3) NULL AFTER owner_unread" },
  { name: "owner_deleted_at", sql: "TIMESTAMP(3) NULL AFTER requester_deleted_at" },
] as const;

async function run() {
  for (const table of TABLES) {
    for (const column of COLUMNS) {
      const [existing] = await pool.query<mysql.RowDataPacket[]>(
        `SHOW COLUMNS FROM ${table} LIKE '${column.name}'`,
      );
      if (existing.length === 0) {
        await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column.name} ${column.sql}`);
        console.log(`ok: added ${table}.${column.name}`);
      } else {
        console.log(`skip: ${table}.${column.name} already exists`);
      }
    }
  }
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("ensure-supply-request-side-delete failed:", error);
    await pool.end();
    process.exit(1);
  });
