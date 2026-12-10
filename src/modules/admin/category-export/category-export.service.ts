import { dbServiceInstance } from "@/core";
import { platformSettingsServiceInstance } from "@modules/platform-settings/platform-settings.service";
import { listingWindowDays } from "@modules/platform-settings/platform-settings.registry";

import type { CategoryExportType } from "@modules/admin/category-export/category-export.dto";
import { buildCategoryExportWorkbook } from "@modules/admin/category-export/category-export.excel";
import {
  CategoryExportRepository,
  type LiveExportCategory,
} from "@modules/admin/category-export/category-export.repository";
import {
  buildExportFilename,
  prepareExportRows,
  toExportRow,
  type ExportRecordType,
  type ExportRow,
  type ExportSourceRow,
} from "@modules/admin/category-export/category-export.rules";

export type CategoryExportFile = {
  filename: string;
  buffer: Buffer;
  count: number;
};

export class AdminCategoryExportService {
  constructor(private readonly repository: CategoryExportRepository) {}

  listCategories() {
    return this.repository.listCategories();
  }

  async export(
    categoryId: number,
    type: CategoryExportType,
    titleSearch?: string,
    now = new Date(),
  ): Promise<CategoryExportFile> {
    const category = await this.repository.findLiveCategory(categoryId);
    const rows = await this.collectRows(category, type, titleSearch, now);
    const prepared = prepareExportRows(rows);

    return {
      filename: buildExportFilename(category.slug, category.id, now),
      buffer: await buildCategoryExportWorkbook(prepared),
      count: prepared.length,
    };
  }

  private async collectRows(
    category: LiveExportCategory,
    type: CategoryExportType,
    titleSearch: string | undefined,
    now: Date,
  ): Promise<ExportRow[]> {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const rows: ExportRow[] = [];

    if (type === "AD" || type === "ALL") {
      rows.push(
        ...this.mapRows(
          "AD",
          await this.repository.listClassified(category.categoryIds, titleSearch),
          category.name,
          now,
          listingWindowDays(expiry, "classified"),
        ),
      );
    }
    if (type === "PRODUCT" || type === "ALL") {
      rows.push(
        ...this.mapRows(
          "PRODUCT",
          await this.repository.listProducts(category.categoryIds, titleSearch),
          category.name,
          now,
          listingWindowDays(expiry, "ownerProduct"),
        ),
      );
    }

    return rows;
  }

  private mapRows(
    recordType: ExportRecordType,
    sources: readonly ExportSourceRow[],
    fallbackCategoryName: string,
    now: Date,
    visibilityDays: number,
  ): ExportRow[] {
    const rows: ExportRow[] = [];
    for (const source of sources) {
      const row = toExportRow(source, recordType, now, visibilityDays);
      if (!row) continue;
      if (!row.categoryName) row.categoryName = fallbackCategoryName;
      rows.push(row);
    }
    return rows;
  }
}

export const adminCategoryExportService = new AdminCategoryExportService(
  new CategoryExportRepository(dbServiceInstance),
);
