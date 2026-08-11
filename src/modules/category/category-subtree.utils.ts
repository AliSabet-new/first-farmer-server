import { and, eq, isNull } from "drizzle-orm";

import { categories } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";

import type { CategoryDomain } from "@modules/category/category.utils";

type FlatCategoryRow = {
  id: number;
  parentId: number | null;
};

type DomainCacheEntry = {
  loadedAt: number;
  rows: FlatCategoryRow[];
};

const CACHE_TTL_MS = 5 * 60 * 1000;
const domainCache = new Map<CategoryDomain, DomainCacheEntry>();

/** Collect `rootId` and all descendant category ids from a flat parent map. */
export function collectCategorySubtreeIds(rows: FlatCategoryRow[], rootId: number): number[] {
  const validIds = new Set(rows.map((row) => row.id));
  if (!validIds.has(rootId)) return [];

  const childrenByParent = new Map<number, number[]>();
  for (const row of rows) {
    if (row.parentId == null) continue;
    const siblings = childrenByParent.get(row.parentId) ?? [];
    siblings.push(row.id);
    childrenByParent.set(row.parentId, siblings);
  }

  const result: number[] = [];
  const stack = [rootId];

  while (stack.length > 0) {
    const id = stack.pop()!;
    result.push(id);
    for (const childId of childrenByParent.get(id) ?? []) {
      stack.push(childId);
    }
  }

  return result;
}

async function loadActiveCategoryRows(db: DbOrTx, domain: CategoryDomain): Promise<FlatCategoryRow[]> {
  const cached = domainCache.get(domain);
  if (cached && Date.now() - cached.loadedAt < CACHE_TTL_MS) {
    return cached.rows;
  }

  const rows = await db
    .select({
      id: categories.id,
      parentId: categories.parentId,
    })
    .from(categories)
    .where(and(eq(categories.domain, domain), eq(categories.status, "ACTIVE"), isNull(categories.deletedAt)));

  domainCache.set(domain, { loadedAt: Date.now(), rows });
  return rows;
}

/** Resolve a feed filter category to itself plus all active descendants in the same domain. */
export async function resolveCategorySubtreeIds(
  db: DbOrTx,
  domain: CategoryDomain,
  categoryId: number,
): Promise<number[]> {
  const rows = await loadActiveCategoryRows(db, domain);
  return collectCategorySubtreeIds(rows, categoryId);
}

/** Drop cached category trees (e.g. after admin category mutations). */
export function invalidateCategorySubtreeCache(domain?: CategoryDomain) {
  if (domain) {
    domainCache.delete(domain);
    return;
  }
  domainCache.clear();
}
