import { and, eq, isNull } from "drizzle-orm";

import { categories } from "@/config";
import { createError, Errors } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";

import {
  normalizeCategoryAttributeFields,
  type CategoryAttributeField,
} from "@modules/category/category-attribute-fields.utils";
import type { CategoryDomain } from "@modules/category/category.utils";

/**
 * Resolve attribute field schema for a category.
 * Walks parent chain so child categories inherit parent definitions.
 */
export async function loadCategoryAttributeFields(
  tx: DbOrTx,
  categoryId: number,
  domain: CategoryDomain,
): Promise<CategoryAttributeField[]> {
  let currentId: number | null = categoryId;
  const seen = new Set<number>();

  while (currentId != null && !seen.has(currentId)) {
    seen.add(currentId);

    const rows = await tx
      .select({
        attributeFields: categories.attributeFields,
        parentId: categories.parentId,
      })
      .from(categories)
      .where(
        and(
          eq(categories.id, currentId),
          eq(categories.domain, domain),
          isNull(categories.deletedAt),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      if (currentId === categoryId) throw createError(Errors.NotFound);
      break;
    }

    const fields = normalizeCategoryAttributeFields(row.attributeFields) ?? [];
    if (fields.length > 0) return fields;

    currentId = row.parentId;
  }

  return [];
}
