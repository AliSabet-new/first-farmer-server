/**
 * Import legacy migrated data from src/config/data/data_new.sql
 *
 * Usage:
 *   bun scripts/import-data-new-sql.ts
 *   bun scripts/import-data-new-sql.ts --database=first_farmer_migrated --reset
 *
 * Requires: schema migrated first (this script runs db:migrate automatically).
 * Do NOT run db:seed (seed-reference.ts) after — it replaces Iran geo IDs.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import mysql from "mysql2/promise";

const SQL_RELATIVE_PATH = join("src", "config", "data", "data_new.sql");

const MYSQL_CLIENT_CANDIDATES = [
  "mysql",
  "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysql.exe",
  "C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysql.exe",
  "C:\\xampp\\mysql\\bin\\mysql.exe",
];

type DbConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
};

function parseArgs() {
  const reset = process.argv.includes("--reset");
  const databaseArg = process.argv.find((arg) => arg.startsWith("--database="));
  const database = databaseArg?.split("=")[1]?.trim() || process.env.DATABASE_NAME || "first_farmer_migrated";
  return { reset, database };
}

function resolveDatabaseUrl(database: string): string {
  const fromEnv = (process.env.DATABASE_URL || "").replace(/\?schema=.*$/, "").trim();
  if (fromEnv) {
    const url = new URL(fromEnv.startsWith("mysql://") ? fromEnv : `mysql://${fromEnv}`);
    url.pathname = `/${database}`;
    return url.toString();
  }

  const host = process.env.DATABASE_HOST || "127.0.0.1";
  const port = process.env.DATABASE_PORT || "3306";
  const user = process.env.DATABASE_USERNAME || "root";
  const password = process.env.DATABASE_PASSWORD || "";
  const auth = password ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}` : encodeURIComponent(user);
  return `mysql://${auth}@${host}:${port}/${database}`;
}

function parseDbConfig(databaseUrl: string): DbConfig {
  const url = new URL(databaseUrl);
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ""),
  };
}

function findMysqlClient(): string | null {
  for (const candidate of MYSQL_CLIENT_CANDIDATES) {
    if (candidate === "mysql") {
      const result = spawnSync("where.exe", ["mysql"], { encoding: "utf8" });
      if (result.status === 0 && result.stdout.trim()) return "mysql";
      continue;
    }
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

async function ensureDatabase(config: Omit<DbConfig, "database">, database: string, reset: boolean) {
  const conn = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    multipleStatements: true,
  });

  try {
    if (reset) {
      console.log(`Dropping database \`${database}\`…`);
      await conn.query(`DROP DATABASE IF EXISTS \`${database}\``);
    }

    console.log(`Ensuring database \`${database}\` exists…`);
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
  } finally {
    await conn.end();
  }
}

function runMigrations(databaseUrl: string) {
  console.log("Running schema migrations…");
  const result = spawnSync("bun", ["scripts/migrate.ts"], {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: "inherit",
    shell: true,
  });

  if (result.status !== 0) {
    throw new Error("db:migrate failed");
  }
}

function importWithMysqlCli(client: string, config: DbConfig, sqlPath: string) {
  console.log(`Importing ${sqlPath} via ${client}… (this may take several minutes)`);

  const args = [
    `-h${config.host}`,
    `-P${String(config.port)}`,
    `-u${config.user}`,
    `--default-character-set=utf8mb4`,
    "--max-allowed-packet=512M",
    config.database,
  ];

  const sql = readFileSync(sqlPath);
  const result = spawnSync(client, args, {
    input: sql,
    env: { ...process.env, MYSQL_PWD: config.password },
    stdio: ["pipe", "inherit", "inherit"],
    maxBuffer: 1024 * 1024 * 1024,
  });

  if (result.status !== 0) {
    throw new Error("SQL import failed (mysql client)");
  }
}

async function importWithMysql2(config: DbConfig, sqlPath: string) {
  console.log(`Importing ${sqlPath} via mysql2… (this may take several minutes)`);
  const conn = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
    multipleStatements: true,
    charset: "utf8mb4",
  });

  try {
    const sql = readFileSync(sqlPath, "utf8");
    await conn.query(sql);
  } finally {
    await conn.end();
  }
}

async function printSummary(config: DbConfig) {
  const conn = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    database: config.database,
  });

  const tables = [
    "provinces",
    "cities",
    "categories",
    "users",
    "classified_listings",
    "owner_product_registrations",
    "articles",
    "feed_items",
  ];

  try {
    console.log("\nRow counts:");
    for (const table of tables) {
      const [rows] = await conn.query<{ c: number }[]>(`SELECT COUNT(*) AS c FROM \`${table}\``);
      const count = Array.isArray(rows) ? Number(rows[0]?.c ?? 0) : 0;
      console.log(`  ${table}: ${count.toLocaleString("en-US")}`);
    }
  } finally {
    await conn.end();
  }
}

async function main() {
  const { reset, database } = parseArgs();
  const sqlPath = join(process.cwd(), SQL_RELATIVE_PATH);

  if (!existsSync(sqlPath)) {
    throw new Error(`SQL file not found: ${sqlPath}`);
  }

  const databaseUrl = resolveDatabaseUrl(database);
  const config = parseDbConfig(databaseUrl);
  const adminConfig = { host: config.host, port: config.port, user: config.user, password: config.password };

  console.log(`Target database: ${config.database}`);
  console.log(`SQL file: ${sqlPath}`);

  await ensureDatabase(adminConfig, config.database, reset);
  runMigrations(databaseUrl);

  const mysqlClient = findMysqlClient();
  if (mysqlClient) {
    importWithMysqlCli(mysqlClient, config, sqlPath);
  } else {
    console.warn("mysql CLI not found — falling back to mysql2 (slower).");
    await importWithMysql2(config, sqlPath);
  }

  await printSummary(config);

  console.log("\nImport complete.");
  console.log(`Set DATABASE_URL to: ${databaseUrl}`);
  console.log("Do not run bun db:seed — it would overwrite legacy province/city IDs.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
