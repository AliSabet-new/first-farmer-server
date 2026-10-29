/**
 * Ensure CONTENT tag: پادکست / podcast
 * Run: bun scripts/seed-podcast-tag.ts
 */
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { tags } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { tags }, mode: "default" });

try {
  const [existing] = await db
    .select({ id: tags.id, name: tags.name, slug: tags.slug })
    .from(tags)
    .where(and(eq(tags.scope, "CONTENT"), eq(tags.slug, "podcast")))
    .limit(1);

  if (existing) {
    console.log(`Podcast tag already exists: #${existing.id} ${existing.name} (${existing.slug})`);
  } else {
    const [inserted] = await db
      .insert(tags)
      .values({
        name: "پادکست",
        slug: "podcast",
        scope: "CONTENT",
        sortOrder: 50,
      })
      .$returningId();

    console.log(`Inserted podcast tag id: ${inserted?.id}`);
  }
} finally {
  await pool.end();
}
