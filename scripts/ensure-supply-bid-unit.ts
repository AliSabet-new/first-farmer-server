import mysql from "mysql2/promise";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);

const TABLES = ["product_supply_bids", "inputs_supply_bids"] as const;
const UNIT_ENUM =
  "ENUM('KG','TON','UNIT','BOX','BUNCH','BASKET','CARTON') NULL";

async function run() {
  for (const table of TABLES) {
    const [columns] = await pool.query<mysql.RowDataPacket[]>(
      `SHOW COLUMNS FROM ${table} LIKE 'unit'`,
    );

    if (columns.length === 0) {
      await pool.query(
        `ALTER TABLE ${table} ADD COLUMN unit ${UNIT_ENUM} AFTER price`,
      );
      console.log(`ok: added ${table}.unit`);
    } else {
      console.log(`skip: ${table}.unit already exists`);
    }
  }
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("ensure-supply-bid-unit failed:", error);
    await pool.end();
    process.exit(1);
  });
