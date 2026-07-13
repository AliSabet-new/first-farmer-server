import { createHash } from "crypto";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import mysql from "mysql2/promise";

function resolveDatabaseUrl(): string {
  const fromEnv = (process.env.DATABASE_URL || "").replace(/\?schema=.*$/, "").trim();
  if (fromEnv) return fromEnv;

  const host = process.env.DATABASE_HOST || "localhost";
  const port = process.env.DATABASE_PORT || "3306";
  const user = process.env.DATABASE_USERNAME || "";
  const password = process.env.DATABASE_PASSWORD || "";
  const name = process.env.DATABASE_NAME || "";

  if (!user || !name) {
    throw new Error(
      "DATABASE_URL is empty and DATABASE_USERNAME/DATABASE_NAME are missing. Set DATABASE_URL (or host credentials) in .env",
    );
  }

  const auth = password ? `${encodeURIComponent(user)}:${encodeURIComponent(password)}` : encodeURIComponent(user);
  return `mysql://${auth}@${host}:${port}/${name}`;
}

function loadJournal(migrationsDir: string) {
  const journalPath = join(migrationsDir, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
    entries: Array<{ tag: string; when: number }>;
  };
  return journal.entries;
}

async function main() {
  const migrationsDir = join(process.cwd(), "src", "config");
  const url = resolveDatabaseUrl();

  console.log(`Connecting… (${url.replace(/:[^:@/]+@/, ":***@")})`);
  const conn = await mysql.createConnection(url);

  await conn.query(`
    CREATE TABLE IF NOT EXISTS __drizzle_migrations (
      id BIGINT PRIMARY KEY AUTO_INCREMENT,
      hash TEXT NOT NULL,
      created_at BIGINT
    )
  `);

  const [appliedRows] = await conn.query("SELECT id, hash, created_at FROM __drizzle_migrations");
  const applied = appliedRows as Array<{ id: number; hash: string; created_at: number | null }>;
  const appliedHashes = new Set(applied.map((row) => row.hash));

  const entries = loadJournal(migrationsDir);
  console.log(`Found ${entries.length} journal entries, ${applied.length} already applied`);

  for (const entry of entries) {
    const sqlPath = join(migrationsDir, `${entry.tag}.sql`);
    const sql = readFileSync(sqlPath, "utf8");
    const hash = createHash("sha256").update(sql).digest("hex");

    if (appliedHashes.has(hash)) {
      console.log(`skip  ${entry.tag}`);
      continue;
    }

    console.log(`apply ${entry.tag}`);
    const statements = sql
      .split("--> statement-breakpoint")
      .map((part) => part.trim())
      .filter(Boolean);

    try {
      for (const statement of statements) {
        await conn.query(statement);
      }
      await conn.query("INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)", [hash, entry.when]);
      console.log(`ok    ${entry.tag} (${statements.length} statements)`);
    } catch (error) {
      console.error(`\nFAILED on ${entry.tag}`);
      console.error(error);
      await conn.end();
      process.exit(1);
    }
  }

  // Warn about orphan sql files not in journal
  const sqlFiles = readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"));
  const journalTags = new Set(entries.map((entry) => `${entry.tag}.sql`));
  const orphans = sqlFiles.filter((name) => !journalTags.has(name));
  if (orphans.length > 0) {
    console.warn(`\nWarning: SQL files not in journal: ${orphans.join(", ")}`);
  }

  console.log("\nMigrations complete.");
  await conn.end();
}

main().catch((error) => {
  console.error("Migration failed:");
  console.error(error);
  process.exit(1);
});
