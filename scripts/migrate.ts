import { createHash } from "crypto";
import { existsSync, readdirSync, readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

function resolveMigrationsDir() {
  // Prefer repo layout relative to this script (…/scripts → …/src/config).
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const fromScript = join(scriptDir, "..", "src", "config");
  if (existsSync(join(fromScript, "meta", "_journal.json"))) {
    return fromScript;
  }
  const fromCwd = join(process.cwd(), "src", "config");
  if (existsSync(join(fromCwd, "meta", "_journal.json"))) {
    return fromCwd;
  }
  throw new Error(
    [
      "Migration journal not found.",
      `Looked for: ${join(fromScript, "meta", "_journal.json")}`,
      `Also tried: ${join(fromCwd, "meta", "_journal.json")}`,
      "Deploy/pull the API repo so `src/config/meta/_journal.json` and `src/config/*.sql` are on the server, then re-run `bun db:migrate`.",
    ].join("\n"),
  );
}

function loadJournal(migrationsDir: string) {
  const journalPath = join(migrationsDir, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
    entries: Array<{ tag: string; when: number }>;
  };
  return journal.entries;
}

/** Rewrite MySQL-8-only SQL so MariaDB (aaPanel) can apply the same files. */
function toMariaDbSafeSql(sql: string) {
  return sql
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\s+DEFAULT\s*\(\s*json_array\s*\(\s*\)\s*\)/gi, "")
    .replace(/\s+DEFAULT\s*\(\s*json_object\s*\(\s*\)\s*\)/gi, "")
    .replace(
      /UNIQUE KEY `uk_business_profiles_active_owner` \(\(IF\(`deleted_at` IS NULL, `owner_user_id`, NULL\)\)\)/gi,
      "UNIQUE KEY `uk_business_profiles_active_owner` (`owner_user_id`)",
    )
    .replace(
      /`active_owner_id` bigint unsigned GENERATED ALWAYS AS \(IF\(`deleted_at` IS NULL, `owner_user_id`, NULL\)\) STORED,?\s*/gi,
      "",
    );
}

/** MySQL/MariaDB errors that mean the object is already in sync — safe to skip for re-runs. */
function isAlreadyAppliedError(error: unknown): boolean {
  const err = error as { errno?: number; code?: string; message?: string; sqlMessage?: string };
  const code = err.errno ?? err.code;
  const msg = `${err.message ?? ""} ${err.sqlMessage ?? ""}`;

  // ER_TABLE_EXISTS_ERROR(1050), ER_DUP_FIELDNAME(1060), ER_DUP_KEYNAME(1061),
  // ER_CANT_DROP_FIELD_OR_KEY(1091), ER_FK_DUP_NAME(1826), ER_DUP_ENTRY(1022),
  // ER_MULTIPLE_PRI_KEY(1068), ER_BLOB_CANT_HAVE_DEFAULT(1101) after a retry,
  // ER_CANT_CREATE_TABLE(1005) — MariaDB often uses this for duplicate FK names (errno 121).
  // ER_BAD_FIELD_ERROR(1054) — legacy backfill UPDATE/DROP when source column never existed.
  const skippable = new Set([
    1005,
    1022,
    1050,
    1054,
    1060,
    1061,
    1068,
    1091,
    1826,
    "ER_TABLE_EXISTS_ERROR",
    "ER_BAD_FIELD_ERROR",
    "ER_DUP_FIELDNAME",
    "ER_DUP_KEYNAME",
    "ER_DUP_ENTRY",
    "ER_FK_DUP_NAME",
    "ER_CANT_CREATE_TABLE",
    "ER_CANT_DROP_FIELD_OR_KEY",
    "ER_MULTIPLE_PRI_KEY",
  ]);
  if (code != null && skippable.has(code)) {
    if (code === 1005 || code === "ER_CANT_CREATE_TABLE") {
      return /Duplicate key|already exists|errno:\s*121/i.test(msg);
    }
    if (code === 1022 || code === "ER_DUP_ENTRY") {
      return /Duplicate key|already exists/i.test(msg);
    }
    if (code === 1054 || code === "ER_BAD_FIELD_ERROR") {
      return /Unknown column/i.test(msg);
    }
    return true;
  }

  return (
    /already exists/i.test(msg) ||
    /Duplicate column/i.test(msg) ||
    /Duplicate key name/i.test(msg) ||
    /Duplicate foreign key/i.test(msg) ||
    /Duplicate key on write or update/i.test(msg) ||
    /Can't DROP /i.test(msg) ||
    /check that column\/key exists/i.test(msg) ||
    /Unknown column/i.test(msg) ||
    /errno:\s*121/i.test(msg)
  );
}

function isDiskFullError(error: unknown): boolean {
  const err = error as { errno?: number; code?: string; message?: string; sqlMessage?: string };
  const msg = `${err.message ?? ""} ${err.sqlMessage ?? ""} ${err.code ?? ""}`;
  return (
    err.errno === 28 ||
    err.errno === 3 ||
    err.code === "EE_WRITE" ||
    err.code === "ENOSPC" ||
    /No space left on device/i.test(msg) ||
    /errno:\s*28/i.test(msg)
  );
}

function diskFullMessage() {
  return [
    "DISK FULL on the MariaDB server (Errcode 28).",
    "This is not a SQL syntax bug. InnoDB cannot copy/alter tables until the disk has free space.",
    "On the VPS run: df -h && df -i",
    "Then free space on the partition that holds the `meidan` datadir, for example:",
    '  - delete old binary logs: mysql -e "PURGE BINARY LOGS BEFORE NOW();"',
    "  - truncate MySQL tmp files / ibtmp1 after stopping MariaDB if it grew huge",
    "  - remove old backups, logs under /www/wwwroot and /www/server/data",
    "Then run bun db:migrate again.",
  ].join("\n");
}

function parseEnumModify(statement: string) {
  const match = statement.match(/^ALTER TABLE `([^`]+)`\s+MODIFY `([^`]+)`\s+enum\(([\s\S]+?)\)/i);
  if (!match) return null;
  const values = [...match[3].matchAll(/'((?:\\'|[^'])*)'/g)].map((item) => item[1]);
  return { table: match[1]!, column: match[2]!, values };
}

async function enumAlreadyMatches(conn: mysql.Connection, table: string, column: string, values: string[]) {
  const [rows] = await conn.query(
    `SELECT COLUMN_TYPE FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  );
  const type = String((rows as Array<{ COLUMN_TYPE?: string }>)[0]?.COLUMN_TYPE ?? "");
  if (!type.toLowerCase().startsWith("enum(")) return false;
  return values.every((value) => type.includes(`'${value}'`));
}

function isUnsupportedAlgorithmError(error: unknown): boolean {
  const msg = `${(error as { message?: string }).message ?? ""} ${(error as { sqlMessage?: string }).sqlMessage ?? ""}`;
  return /ALGORITHM|INSTANT|INPLACE|COPY/i.test(msg) && /not support|cannot|don't support|doesn't support|Unknown/i.test(msg);
}

async function runStatement(conn: mysql.Connection, statement: string) {
  const enumModify = parseEnumModify(statement);
  if (enumModify && (await enumAlreadyMatches(conn, enumModify.table, enumModify.column, enumModify.values))) {
    return "skipped";
  }

  try {
    await conn.query(statement);
    return "applied";
  } catch (error) {
    if (isDiskFullError(error)) {
      throw new Error(diskFullMessage(), { cause: error });
    }
    if (statement.includes("ALGORITHM=") && isUnsupportedAlgorithmError(error)) {
      const fallback = statement.replace(/,?\s*ALGORITHM\s*=\s*\w+/gi, "");
      try {
        await conn.query(fallback);
        return "applied";
      } catch (fallbackError) {
        if (isDiskFullError(fallbackError)) {
          throw new Error(diskFullMessage(), { cause: fallbackError });
        }
        throw fallbackError;
      }
    }
    throw error;
  }
}

async function main() {
  const migrationsDir = resolveMigrationsDir();
  const url = resolveDatabaseUrl();

  console.log(`Migrations: ${migrationsDir}`);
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
    const sql = toMariaDbSafeSql(readFileSync(sqlPath, "utf8"));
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
          const result = await runStatement(conn, statement);
          if (result === "skipped") skippedCount += 1;
          else appliedCount += 1;
        } catch (error) {
          if (isDiskFullError(error) || (error instanceof Error && error.message.startsWith("DISK FULL"))) {
            throw error instanceof Error && error.message.startsWith("DISK FULL")
              ? error
              : new Error(diskFullMessage(), { cause: error });
          }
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

  // Always heal critical podcast columns — even if journal said "skip"
  // (e.g. tag recorded without columns, or deploy pulled code before SQL).
  await ensureBlogPodcastSchema(conn);

  console.log("\nMigrations complete.");
  await conn.end();
}

async function columnExists(conn: mysql.Connection, table: string, column: string) {
  const [rows] = await conn.query(
    `SELECT 1 AS ok FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
     LIMIT 1`,
    [table, column],
  );
  return (rows as unknown[]).length > 0;
}

async function tableExists(conn: mysql.Connection, table: string) {
  const [rows] = await conn.query(
    `SELECT 1 AS ok FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
     LIMIT 1`,
    [table],
  );
  return (rows as unknown[]).length > 0;
}

async function indexExists(conn: mysql.Connection, table: string, indexName: string) {
  const [rows] = await conn.query(
    `SELECT 1 AS ok FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
     LIMIT 1`,
    [table, indexName],
  );
  return (rows as unknown[]).length > 0;
}

async function foreignKeyExists(conn: mysql.Connection, constraintName: string) {
  const [rows] = await conn.query(
    `SELECT 1 AS ok FROM information_schema.TABLE_CONSTRAINTS
     WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_NAME = ? AND CONSTRAINT_TYPE = 'FOREIGN KEY'
     LIMIT 1`,
    [constraintName],
  );
  return (rows as unknown[]).length > 0;
}

/** Idempotent heal for blog podcast schema required by current API selects. */
async function ensureBlogPodcastSchema(conn: mysql.Connection) {
  console.log("\nEnsuring blog podcast schema…");

  const steps: Array<{ label: string; needed: () => Promise<boolean>; sql: string }> = [
    {
      label: "podcast_groups table",
      needed: async () => !(await tableExists(conn, "podcast_groups")),
      sql: `CREATE TABLE IF NOT EXISTS \`podcast_groups\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`title\` varchar(255) NOT NULL,
  \`slug\` varchar(255) NOT NULL,
  \`description\` text,
  \`cover_image_path\` varchar(512),
  \`sort_order\` int NOT NULL DEFAULT 0,
  \`is_active\` boolean NOT NULL DEFAULT true,
  \`created_at\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updated_at\` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  \`deleted_at\` timestamp(3) NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uk_podcast_groups_slug\` (\`slug\`),
  KEY \`ix_podcast_groups_active_sort\` (\`is_active\`, \`sort_order\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    },
    {
      label: "articles.audio_path",
      needed: async () => !(await columnExists(conn, "articles", "audio_path")),
      sql: "ALTER TABLE `articles` ADD COLUMN `audio_path` varchar(512) NULL",
    },
    {
      label: "articles.video_public_id",
      needed: async () => !(await columnExists(conn, "articles", "video_public_id")),
      sql: "ALTER TABLE `articles` ADD COLUMN `video_public_id` varchar(64) NULL",
    },
    {
      label: "articles.duration_seconds",
      needed: async () => !(await columnExists(conn, "articles", "duration_seconds")),
      sql: "ALTER TABLE `articles` ADD COLUMN `duration_seconds` int unsigned NULL",
    },
    {
      label: "articles.episode_number",
      needed: async () => !(await columnExists(conn, "articles", "episode_number")),
      sql: "ALTER TABLE `articles` ADD COLUMN `episode_number` int unsigned NULL",
    },
    {
      label: "articles.podcast_group_id",
      needed: async () => !(await columnExists(conn, "articles", "podcast_group_id")),
      sql: "ALTER TABLE `articles` ADD COLUMN `podcast_group_id` int unsigned NULL",
    },
    {
      label: "articles.previous_episode_id",
      needed: async () => !(await columnExists(conn, "articles", "previous_episode_id")),
      sql: "ALTER TABLE `articles` ADD COLUMN `previous_episode_id` bigint unsigned NULL",
    },
    {
      label: "articles.next_episode_id",
      needed: async () => !(await columnExists(conn, "articles", "next_episode_id")),
      sql: "ALTER TABLE `articles` ADD COLUMN `next_episode_id` bigint unsigned NULL",
    },
    {
      label: "articles.host_name",
      needed: async () => !(await columnExists(conn, "articles", "host_name")),
      sql: "ALTER TABLE `articles` ADD COLUMN `host_name` varchar(255) NULL",
    },
    {
      label: "articles.guest_name",
      needed: async () => !(await columnExists(conn, "articles", "guest_name")),
      sql: "ALTER TABLE `articles` ADD COLUMN `guest_name` varchar(255) NULL",
    },
    {
      label: "articles.guest_title",
      needed: async () => !(await columnExists(conn, "articles", "guest_title")),
      sql: "ALTER TABLE `articles` ADD COLUMN `guest_title` varchar(512) NULL",
    },
    {
      label: "ix_articles_podcast_group",
      needed: async () =>
        (await columnExists(conn, "articles", "podcast_group_id")) &&
        !(await indexExists(conn, "articles", "ix_articles_podcast_group")),
      sql: "CREATE INDEX `ix_articles_podcast_group` ON `articles` (`podcast_group_id`)",
    },
    {
      label: "articles_podcast_group_id_fk",
      needed: async () =>
        (await tableExists(conn, "podcast_groups")) &&
        (await columnExists(conn, "articles", "podcast_group_id")) &&
        !(await foreignKeyExists(conn, "articles_podcast_group_id_podcast_groups_id_fk")),
      sql: `ALTER TABLE \`articles\`
  ADD CONSTRAINT \`articles_podcast_group_id_podcast_groups_id_fk\`
  FOREIGN KEY (\`podcast_group_id\`) REFERENCES \`podcast_groups\` (\`id\`)
  ON DELETE SET NULL ON UPDATE CASCADE`,
    },
  ];

  let healed = 0;
  for (const step of steps) {
    if (!(await step.needed())) {
      console.log(`ok     ${step.label}`);
      continue;
    }
    try {
      await conn.query(step.sql);
      healed += 1;
      console.log(`healed ${step.label}`);
    } catch (error) {
      if (isAlreadyAppliedError(error)) {
        console.log(`ok     ${step.label} (race/exists)`);
        continue;
      }
      if (isDiskFullError(error)) {
        throw new Error(diskFullMessage(), { cause: error });
      }
      console.error(`FAILED ensuring ${step.label}`);
      throw error;
    }
  }

  if (!(await columnExists(conn, "articles", "audio_path"))) {
    throw new Error(
      "Blog podcast heal failed: articles.audio_path is still missing after ensureBlogPodcastSchema.",
    );
  }

  console.log(
    healed > 0
      ? `Blog podcast schema healed (${healed} change(s)).`
      : "Blog podcast schema already present.",
  );
}

main().catch((error) => {
  console.error("Migration failed:");
  console.error(error);
  process.exit(1);
});
