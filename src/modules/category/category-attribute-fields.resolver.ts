import type { DbOrTx } from "@/common/types/db.types";

import { loadCategoryAttributeFields } from "@modules/category/category-attribute-fields.loader";
import { sanitizeListingAttributes } from "@modules/category/category-attribute-fields.utils";
import type { CategoryDomain } from "@modules/category/category.utils";

export async function resolveSanitizedListingAttributes(
  tx: DbOrTx,
  input: {
    domain: CategoryDomain;
    categoryId: number;
    attributes?: Record<string, unknown> | null;
    existingAttributes?: Record<string, unknown> | null;
  },
) {
  const fields = await loadCategoryAttributeFields(tx, input.categoryId, input.domain);
  const raw =
    input.attributes !== undefined ? input.attributes : (input.existingAttributes ?? null);
  return sanitizeListingAttributes(fields, raw);
}
