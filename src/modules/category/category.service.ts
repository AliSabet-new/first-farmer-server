import { and, asc, eq, isNull } from "drizzle-orm";

import { categories } from "@/config";
import { ErrorDefinitions } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { CATEGORY_DETAIL_SELECT, CATEGORY_LIST_SELECT } from "@modules/category/category.constants";
import { buildCategoryTree } from "@modules/category/category.utils";
import type { CategoryListQuerySchemaType, CategoryTreeQuerySchemaType } from "@modules/category/category.dto";

export class CategoryService {
  constructor(private readonly db: DBService) {}

  async list(query: CategoryListQuerySchemaType) {
    const { domain, parentId, root } = query;

    const filters = and(
      eq(categories.domain, domain),
      eq(categories.status, "ACTIVE"),
      isNull(categories.deletedAt),
      parentId != null ? eq(categories.parentId, parentId) : undefined,
      root === true ? isNull(categories.parentId) : undefined,
    );

    return this.db.instance
      .select(CATEGORY_LIST_SELECT)
      .from(categories)
      .where(filters)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
  }

  async tree(query: CategoryTreeQuerySchemaType) {
    const rows = await this.db.instance
      .select({
        id: categories.id,
        parentId: categories.parentId,
        domain: categories.domain,
        name: categories.name,
        slug: categories.slug,
        icon: categories.icon,
        sortOrder: categories.sortOrder,
        attributeFields: categories.attributeFields,
      })
      .from(categories)
      .where(
        and(eq(categories.domain, query.domain), eq(categories.status, "ACTIVE"), isNull(categories.deletedAt)),
      )
      .orderBy(asc(categories.sortOrder), asc(categories.name));

    return buildCategoryTree(rows);
  }

  async getPublic(id: number) {
    const [row] = await this.db.instance
      .select(CATEGORY_DETAIL_SELECT)
      .from(categories)
      .where(
        and(eq(categories.id, id), eq(categories.status, "ACTIVE"), isNull(categories.deletedAt)),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const children = await this.db.instance
      .select(CATEGORY_LIST_SELECT)
      .from(categories)
      .where(
        and(eq(categories.parentId, id), eq(categories.status, "ACTIVE"), isNull(categories.deletedAt)),
      )
      .orderBy(asc(categories.sortOrder), asc(categories.name));

    return { ...row, children };
  }
}

export const categoryServiceInstance = new CategoryService(dbServiceInstance);
