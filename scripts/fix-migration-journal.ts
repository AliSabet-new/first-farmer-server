import { createHash } from "crypto";
import { readFileSync } from "fs";
import mysql from "mysql2/promise";

const journal = JSON.parse(readFileSync("src/config/meta/_journal.json", "utf8")) as {
  entries: Array<{ tag: string; when: number }>;
};

const url = (process.env.DATABASE_URL ?? "").replace(/\?schema=.*$/, "");
const conn = await mysql.createConnection(url);

for (const entry of journal.entries) {
  const sql = readFileSync(`src/config/${entry.tag}.sql`, "utf8");
  const hash = createHash("sha256").update(sql).digest("hex");

  const [rows] = await conn.query("SELECT id, created_at FROM __drizzle_migrations WHERE hash = ?", [hash]);
  const existing = rows as Array<{ id: number; created_at: number }>;

  if (existing.length === 0) {
    await conn.query("INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)", [hash, entry.when]);
    console.log(`inserted ${entry.tag}`);
    continue;
  }

  if (Number(existing[0].created_at) !== entry.when) {
    await conn.query("UPDATE __drizzle_migrations SET created_at = ? WHERE id = ?", [entry.when, existing[0].id]);
    console.log(`updated ${entry.tag}: ${existing[0].created_at} -> ${entry.when}`);
  } else {
    console.log(`ok ${entry.tag}`);
  }
}

const [finalRows] = await conn.query(
  "SELECT id, LEFT(hash, 12) AS hash_prefix, created_at FROM __drizzle_migrations ORDER BY created_at",
);
console.log(finalRows);

await conn.end();
