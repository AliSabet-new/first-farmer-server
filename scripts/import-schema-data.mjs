import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

const ROOT = path.resolve(import.meta.dirname, "..");
const SQL_FILE = path.join(ROOT, "schema.sql");

const config = {
  host: process.env.DATABASE_HOST || "127.0.0.1",
  user: process.env.DATABASE_USERNAME || "root",
  password: process.env.DATABASE_PASSWORD || "",
  port: Number(process.env.DATABASE_PORT || 3306),
  database: process.env.DATABASE_NAME || "test",
  multipleStatements: true,
  charset: "utf8mb4",
  infileStreamFactory: (name) => fs.createReadStream(name),
};

function loadDotEnv() {
  const envPath = path.join(ROOT, ".env");
  if (!fs.existsSync(envPath)) return;
  const text = fs.readFileSync(envPath, "utf8");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

async function* splitSqlStatements(filePath) {
  const stream = fs.createReadStream(filePath, { encoding: "utf8", highWaterMark: 8 * 1024 * 1024 });
  let buffer = "";
  let inSingle = false;
  let inDouble = false;
  let inBacktick = false;
  let inLineComment = false;
  let inBlockComment = false;
  let escaped = false;

  for await (const chunk of stream) {
    for (let i = 0; i < chunk.length; i++) {
      const ch = chunk[i];
      const next = chunk[i + 1];

      if (inLineComment) {
        buffer += ch;
        if (ch === "\n") inLineComment = false;
        continue;
      }
      if (inBlockComment) {
        buffer += ch;
        if (ch === "*" && next === "/") {
          buffer += next;
          i++;
          inBlockComment = false;
        }
        continue;
      }

      if (!inSingle && !inDouble && !inBacktick) {
        if (ch === "-" && next === "-") {
          buffer += ch;
          inLineComment = true;
          continue;
        }
        if (ch === "/" && next === "*") {
          buffer += ch;
          inBlockComment = true;
          continue;
        }
        if (ch === "#") {
          buffer += ch;
          inLineComment = true;
          continue;
        }
      }

      buffer += ch;

      if (escaped) {
        escaped = false;
        continue;
      }

      if (ch === "\\" && (inSingle || inDouble)) {
        escaped = true;
        continue;
      }

      if (ch === "'" && !inDouble && !inBacktick) inSingle = !inSingle;
      else if (ch === '"' && !inSingle && !inBacktick) inDouble = !inDouble;
      else if (ch === "`" && !inSingle && !inDouble) inBacktick = !inBacktick;
      else if (ch === ";" && !inSingle && !inDouble && !inBacktick) {
        const stmt = buffer.trim();
        buffer = "";
        if (stmt && stmt !== ";") yield stmt.replace(/;$/, "").trim();
      }
    }
  }

  const tail = buffer.trim();
  if (tail) yield tail.replace(/;$/, "").trim();
}

function tableFromInsert(stmt) {
  const m = stmt.match(/^INSERT\s+INTO\s+`?([A-Za-z0-9_]+)`?/i);
  return m?.[1] ?? null;
}

async function main() {
  loadDotEnv();

  if (!fs.existsSync(SQL_FILE)) {
    throw new Error(`Missing file: ${SQL_FILE}`);
  }

  const conn = await mysql.createConnection({
    host: process.env.DATABASE_HOST || config.host,
    user: process.env.DATABASE_USERNAME || config.user,
    password: process.env.DATABASE_PASSWORD || config.password,
    port: Number(process.env.DATABASE_PORT || config.port),
    database: process.env.DATABASE_NAME || config.database,
    multipleStatements: false,
    charset: "utf8mb4",
    connectTimeout: 60_000,
  });

  console.log(
    `Importing ${SQL_FILE} -> ${process.env.DATABASE_NAME || config.database} @ ${process.env.DATABASE_HOST || config.host}`,
  );

  await conn.query("SET NAMES utf8mb4");
  await conn.query("SET FOREIGN_KEY_CHECKS=0");
  await conn.query("SET UNIQUE_CHECKS=0");
  await conn.query("SET sql_mode='NO_ENGINE_SUBSTITUTION'");
  try {
    await conn.query("SET SESSION max_allowed_packet=1073741824");
  } catch {
    // ignore if not permitted
  }

  const counts = new Map();
  let ok = 0;
  let failed = 0;
  const errors = [];

  for await (const stmt of splitSqlStatements(SQL_FILE)) {
    if (!stmt) continue;
    if (/^SET\s+/i.test(stmt)) continue;
    if (/^USE\s+/i.test(stmt)) continue;

    const table = tableFromInsert(stmt) ?? "other";
    try {
      await conn.query(stmt);
      ok++;
      counts.set(table, (counts.get(table) ?? 0) + 1);
      if (ok % 25 === 0) process.stdout.write(`\rstatements ok=${ok} failed=${failed}`);
    } catch (err) {
      failed++;
      const msg = err?.sqlMessage || err?.message || String(err);
      errors.push({ table, msg, preview: stmt.slice(0, 160).replace(/\s+/g, " ") });
      if (errors.length <= 20) {
        console.error(`\nERROR [${table}]: ${msg}`);
      }
    }
  }

  await conn.query("SET FOREIGN_KEY_CHECKS=1");
  await conn.query("SET UNIQUE_CHECKS=1");

  console.log(`\nDone. ok=${ok} failed=${failed}`);
  console.log("Statements per table:");
  for (const [table, n] of [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    console.log(`  ${table}: ${n}`);
  }

  const [tables] = await conn.query("SHOW TABLES");
  console.log(`\nTables in DB: ${tables.length}`);
  for (const row of tables) {
    const name = Object.values(row)[0];
    const [[{ c }]] = await conn.query(`SELECT COUNT(*) AS c FROM \`${name}\``);
    if (c > 0) console.log(`  ${name}: ${c}`);
  }

  if (errors.length) {
    console.log(`\nFirst errors (${Math.min(errors.length, 20)} of ${errors.length}):`);
    for (const e of errors.slice(0, 20)) {
      console.log(`- ${e.table}: ${e.msg}`);
    }
  }

  await conn.end();
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
