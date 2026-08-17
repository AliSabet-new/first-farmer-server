import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { categories, ownerProductRegistrations } from "@/config/schema/tables";

const pool = mysql.createPool(process.env.DATABASE_URL!);
const db = drizzle(pool, { mode: "default" });

const allCats = await db
  .select({
    id: categories.id,
    parentId: categories.parentId,
    name: categories.name,
  })
  .from(categories)
  .where(and(eq(categories.domain, "OWNER_PRODUCT"), isNull(categories.deletedAt)));

const byParent = new Map<number, number[]>();
for (const row of allCats) {
  if (row.parentId == null) continue;
  const list = byParent.get(row.parentId) ?? [];
  list.push(row.id);
  byParent.set(row.parentId, list);
}

function subtree(rootId: number) {
  const ids: number[] = [];
  const stack = [rootId];
  while (stack.length) {
    const id = stack.pop()!;
    ids.push(id);
    for (const childId of byParent.get(id) ?? []) stack.push(childId);
  }
  return ids;
}

const orchardRoot = allCats.find((row) => row.parentId == null && row.name.trim() === "محصولات باغی")!;
const cropRoot = allCats.find((row) => row.parentId == null && row.name.trim() === "محصولات زراعی")!;
const orchardIds = subtree(orchardRoot.id);
const cropIds = subtree(cropRoot.id);

const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

const statsFor = async (ids: number[], label: string) => {
  const [row] = await db
    .select({
      total: sql<number>`count(*)`.mapWith(Number),
      recent: sql<number>`sum(case when ${ownerProductRegistrations.publishedAt} is null or ${ownerProductRegistrations.publishedAt} >= ${cutoff} then 1 else 0 end)`.mapWith(
        Number,
      ),
      maxPublished: sql<Date>`max(${ownerProductRegistrations.publishedAt})`,
      minPublished: sql<Date>`min(${ownerProductRegistrations.publishedAt})`,
    })
    .from(ownerProductRegistrations)
    .where(
      and(
        inArray(ownerProductRegistrations.categoryId, ids),
        eq(ownerProductRegistrations.status, "ACTIVE"),
        eq(ownerProductRegistrations.approvalStatus, "APPROVED"),
        isNull(ownerProductRegistrations.deletedAt),
      ),
    );
  console.log(label, { ...row, cutoff });
};

await statsFor(orchardIds, "orchard");
await statsFor(cropIds, "crop");

await pool.end();
