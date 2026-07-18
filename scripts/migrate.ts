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

/** MySQL/MariaDB errors that mean the object is already in sync — safe to skip for re-runs. */
function isAlreadyAppliedError(error: unknown): boolean {
  const err = error as { errno?: number; code?: string; message?: string; sqlMessage?: string };
  const code = err.errno ?? err.code;
  const msg = `${err.message ?? ""} ${err.sqlMessage ?? ""}`;

  // ER_TABLE_EXISTS_ERROR(1050), ER_DUP_FIELDNAME(1060), ER_DUP_KEYNAME(1061),
  // ER_CANT_DROP_FIELD_OR_KEY(1091), ER_FK_DUP_NAME(1826),
  // ER_CANT_CREATE_TABLE(1005) — MariaDB often uses this for duplicate FK names (errno 121).
  const skippable = new Set([
    1005,
    1050,
    1060,
    1061,
    1091,
    1826,
    "ER_TABLE_EXISTS_ERROR",
    "ER_DUP_FIELDNAME",
    "ER_DUP_KEYNAME",
    "ER_FK_DUP_NAME",
    "ER_CANT_CREATE_TABLE",
  ]);
  if (code != null && skippable.has(code)) {
    // Only treat 1005 as skippable when it is a duplicate-object collision.
    if (code === 1005 || code === "ER_CANT_CREATE_TABLE") {
      return /Duplicate key|already exists|errno:\s*121/i.test(msg);
    }
    return true;
  }

  return (
    /already exists/i.test(msg) ||
    /Duplicate column/i.test(msg) ||
    /Duplicate key name/i.test(msg) ||
    /Duplicate foreign key/i.test(msg) ||
    /Duplicate key on write or update/i.test(msg) ||
    /errno:\s*121/i.test(msg)
  );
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
      created_at BIGINT,
      tag VARCHAR(255) NULL
    )
  `);

  // Older DBs may lack `tag` — add it if missing.
  try {
    await conn.query("ALTER TABLE __drizzle_migrations ADD COLUMN tag VARCHAR(255) NULL");
  } catch (error) {
    if (!isAlreadyAppliedError(error)) {
      // ignore unknown column add failures that aren't "already exists"
      const msg = String((error as { message?: string }).message ?? "");
      if (!/Duplicate column/i.test(msg)) {
        // keep going; tag is optional helper
      }
    }
  }

  const [appliedRows] = await conn.query("SELECT id, hash, created_at, tag FROM __drizzle_migrations");
  const applied = appliedRows as Array<{ id: number; hash: string; created_at: number | null; tag: string | null }>;
  const appliedHashes = new Set(applied.map((row) => row.hash));
  const appliedTags = new Set(applied.map((row) => row.tag).filter(Boolean) as string[]);

  const entries = loadJournal(migrationsDir);
  console.log(`Found ${entries.length} journal entries, ${applied.length} already applied`);

  for (const entry of entries) {
    const sqlPath = join(migrationsDir, `${entry.tag}.sql`);
    const sql = readFileSync(sqlPath, "utf8");
    const hash = createHash("sha256").update(sql).digest("hex");

    if (appliedHashes.has(hash) || appliedTags.has(entry.tag)) {
      console.log(`skip  ${entry.tag}`);
      continue;
    }

    console.log(`apply ${entry.tag}`);
    const statements = sql
      .split("--> statement-breakpoint")
      .map((part) => part.trim())
      .filter(Boolean);

    let appliedCount = 0;
    let skippedCount = 0;

    try {
      for (const statement of statements) {
        try {
          await conn.query(statement);
          appliedCount += 1;
        } catch (error) {
          if (isAlreadyAppliedError(error)) {
            skippedCount += 1;
            continue;
          }
          throw error;
        }
      }
      await conn.query("INSERT INTO __drizzle_migrations (hash, created_at, tag) VALUES (?, ?, ?)", [
        hash,
        entry.when,
        entry.tag,
      ]);
      console.log(`ok    ${entry.tag} (${appliedCount} applied, ${skippedCount} already-present)`);
    } catch (error) {
      console.error(`\nFAILED on ${entry.tag}`);
      console.error(error);
      await conn.end();
      process.exit(1);
    }
  }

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
