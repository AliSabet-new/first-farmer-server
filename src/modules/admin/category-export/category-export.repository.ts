import { and, asc, eq, isNull } from "drizzle-orm";

import { createError, Errors } from "@/common";
import type { DBService } from "@/core";
import { categories } from "@/config/schema/tables";

import {
  classifiedExportQuery,
  productExportQuery,
  type ExportDatabase,
} from "@modules/admin/category-export/category-export.query";
import {
  collectInBatches,
  requireLiveCategory,
  selectedExportCategoryIds,
  type ExportSourceRow,
} from "@modules/admin/category-export/category-export.rules";

export type LiveExportCategory = {
  id: number;
  name: string;
  slug: string;
  categoryIds: number[];
};

export class CategoryExportRepository {
  constructor(private readonly database: DBService) {}

  /** Every category still in the database, including inactive ones. Soft-deleted rows stay out. */
  listCategories() {
    return this.database.instance
      .select({
        id: categories.id,
        name: categories.name,
        domain: categories.domain,
        parentId: categories.parentId,
      })
      .from(categories)
      .where(isNull(categories.deletedAt))
      .orderBy(asc(categories.domain), asc(categories.name), asc(categories.id));
  }

  /** The chosen category and its non-deleted descendants in the same domain. */
  async findLiveCategory(categoryId: number): Promise<LiveExportCategory> {
    const [row] = await this.database.instance
      .select({
        id: categories.id,
        deletedAt: categories.deletedAt,
        name: categories.name,
        slug: categories.slug,
        domain: categories.domain,
      })
      .from(categories)
      .where(eq(categories.id, categoryId))
      .limit(1);

    const live = requireLiveCategory(row);
    const family = await this.database.instance
      .select({
        id: categories.id,
        parentId: categories.parentId,
      })
      .from(categories)
      .where(and(eq(categories.domain, live.domain), isNull(categories.deletedAt)));

    return {
      id: live.id,
      name: live.name,
      slug: live.slug,
      categoryIds: selectedExportCategoryIds(live.id, family),
    };
  }

  listClassified(categoryIds: number[], titleSearch?: string): Promise<ExportSourceRow[]> {
    return this.list(categoryIds, classifiedExportQuery, titleSearch);
  }

  listProducts(categoryIds: number[], titleSearch?: string): Promise<ExportSourceRow[]> {
    return this.list(categoryIds, productExportQuery, titleSearch);
  }

  private list(
    categoryIds: number[],
    query: (
      database: ExportDatabase,
      categoryIds: number[],
      cursor: { createdAt: Date; id: number } | null,
      titleSearch?: string,
    ) => PromiseLike<readonly ExportSourceRow[]>,
    titleSearch?: string,
  ): Promise<ExportSourceRow[]> {
    if (categoryIds.length === 0) throw createError(Errors.NotFound);
    const database = this.database.instance as unknown as ExportDatabase;
    return collectInBatches((cursor) => query(database, categoryIds, cursor, titleSearch));
  }
}
