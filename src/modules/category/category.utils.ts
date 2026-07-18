import { and, eq, ne } from "drizzle-orm";

import { categories } from "@/config";
import { slugify } from "@/common/utils/slug";
import { CATEGORY_DOMAINS } from "@/config/schema/enums";
import type { DbOrTx } from "@/common/types/db.types";

import type { CategoryTreeNode } from "@modules/category/category.constants";

export type CategoryDomain = (typeof CATEGORY_DOMAINS)[number];

export async function resolveUniqueCategorySlug(
  tx: DbOrTx,
  domain: CategoryDomain,
  name: string,
  explicitSlug?: string,
  excludeId?: number,
): Promise<string> {
  const base = explicitSlug?.trim() || slugify(name, "avalkeshavarz-category");

  let candidate = base;
  let suffix = 0;

  while (true) {
    const [row] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.domain, domain),
          eq(categories.slug, candidate),
          excludeId != null ? ne(categories.id, excludeId) : undefined,
        ),
      )
      .limit(1);

    if (!row) return candidate;
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
}

type FlatCategory = {
  id: number;
  parentId: number | null;
  domain: string;
  name: string;
  slug: string;
  icon: string | null;
  sortOrder: number;
  attributeFields?: unknown;
};

export function buildCategoryTree(rows: FlatCategory[]): CategoryTreeNode[] {
  const nodes = new Map<number, CategoryTreeNode>();

  for (const row of rows) {
    nodes.set(row.id, { ...row, attributeFields: row.attributeFields ?? null, children: [] });
  }

  const roots: CategoryTreeNode[] = [];

  for (const row of rows) {
    const node = nodes.get(row.id)!;
    if (row.parentId != null && nodes.has(row.parentId)) {
      nodes.get(row.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortNodes = (list: CategoryTreeNode[]) => {
    list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "fa"));
    for (const node of list) sortNodes(node.children);
  };

  sortNodes(roots);
  return roots;
}
