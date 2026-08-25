import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

const pool = mysql.createPool(resolveDatabaseUrl());

const TABLES = [
  {
    name: "product_supply_bid_media",
    bidFk: "product_supply_bids",
    fkName: "product_supply_bid_media_bid_id_product_supply_bids_id_fk",
  },
  {
    name: "inputs_supply_bid_media",
    bidFk: "inputs_supply_bids",
    fkName: "inputs_supply_bid_media_bid_id_inputs_supply_bids_id_fk",
  },
] as const;

async function run() {
  for (const table of TABLES) {
    const [existing] = await pool.query<mysql.RowDataPacket[]>(
      `SHOW TABLES LIKE '${table.name}'`,
    );
    if (existing.length > 0) {
      console.log(`skip: ${table.name} already exists`);
      continue;
    }

    await pool.query(`
      CREATE TABLE \`${table.name}\` (
        \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        \`bid_id\` BIGINT UNSIGNED NOT NULL,
        \`file_path\` VARCHAR(512) NOT NULL,
        \`sort_order\` INT NOT NULL DEFAULT 0,
        \`created_at\` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updated_at\` TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        \`deleted_at\` TIMESTAMP(3) NULL,
        PRIMARY KEY (\`id\`),
        KEY \`ix_${table.name.slice(0, 20)}_bid_sort\` (\`bid_id\`, \`sort_order\`),
        CONSTRAINT \`${table.fkName}\`
          FOREIGN KEY (\`bid_id\`) REFERENCES \`${table.bidFk}\` (\`id\`)
          ON DELETE CASCADE ON UPDATE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log(`ok: created ${table.name}`);
  }
}

run()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("ensure-supply-bid-media failed:", error);
    await pool.end();
    process.exit(1);
  });
