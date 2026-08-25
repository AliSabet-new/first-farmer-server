import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

/**
 * Soft side-delete columns for supply requests (buyer vs supplier hide without hard delete).
 * Production error without these:
 *   Unknown column 'product_supply_requests.requester_deleted_at' in 'WHERE'
 */
const TABLES = ["product_supply_requests", "inputs_supply_requests"] as const;
const COLUMNS = [
  { name: "requester_deleted_at", sql: "TIMESTAMP(3) NULL AFTER owner_unread" },
  { name: "owner_deleted_at", sql: "TIMESTAMP(3) NULL AFTER requester_deleted_at" },
] as const;

async function columnExists(conn: mysql.Connection, table: string, column: string) {
  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT 1 AS ok FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
     LIMIT 1`,
    [table, column],
  );
  return rows.length > 0;
}

async function run() {
  const url = resolveDatabaseUrl();
  console.log(`ensure-supply-request-side-delete… (${url.replace(/:[^:@/]+@/, ":***@")})`);
  const conn = await mysql.createConnection(url);

  try {
    for (const table of TABLES) {
      for (const column of COLUMNS) {
        if (await columnExists(conn, table, column.name)) {
          console.log(`skip: ${table}.${column.name}`);
          continue;
        }
        await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column.name}\` ${column.sql}`);
        console.log(`ok: added ${table}.${column.name}`);
      }
    }
    console.log("ensure-supply-request-side-delete complete.");
  } finally {
    await conn.end();
  }
}

run().catch((error) => {
  console.error("ensure-supply-request-side-delete failed:", error);
  process.exit(1);
});
