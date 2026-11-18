import { and, eq, inArray, isNotNull, isNull, notInArray, sql } from "drizzle-orm";

import { categories, cities, ownerProductRegistrations } from "@/config";
import { DBService, dbServiceInstance } from "@/core";
import { resolveCategorySubtreeIds } from "@modules/category/category-subtree.utils";
import { listingVisibilityWhere, mergeWhere, publishableFeedWhere } from "@modules/listing/listing-feed.utils";
import { listingWindowDays, platformSettingsServiceInstance } from "@modules/platform-settings";

import type { ProductAnalyticsQuerySchemaType } from "@modules/product-analytics/product-analytics.dto";

const ORCHARD_ROOT_NAME = "محصولات باغی";
const ORCHARD_SLUG_HINTS = ["fruits", "باغی", "baghi", "orchard"];

/** Convert stored weight to kilograms (PACK/COUNT treated as 0 for mass analytics). */
const weightKgExpr = sql<number>`CASE
  WHEN ${ownerProductRegistrations.weight} IS NULL THEN 0
  WHEN ${ownerProductRegistrations.weightUnit} = 'TON' THEN CAST(${ownerProductRegistrations.weight} AS DECIMAL(18,6)) * 1000
  WHEN ${ownerProductRegistrations.weightUnit} = 'GRAM' THEN CAST(${ownerProductRegistrations.weight} AS DECIMAL(18,6)) / 1000
  WHEN ${ownerProductRegistrations.weightUnit} = 'KG' THEN CAST(${ownerProductRegistrations.weight} AS DECIMAL(18,6))
  ELSE 0
END`;

export type ProductAnalyticsBreakdownItem = {
  categoryId: number;
  name: string;
  count: number;
  amount: number;
  area: number;
};

export type ProductAnalyticsResult = {
  datas: ProductAnalyticsBreakdownItem[];
  totalFilteredProducts: number;
  totalArea: number;
  totalAmount: number;
  grt: { name: string; count: number; area: number; amount: number } | null;
};

export class ProductAnalyticsService {
  constructor(private readonly db: DBService) {}

  async getOwnerProductStats(query: ProductAnalyticsQuerySchemaType): Promise<ProductAnalyticsResult> {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const orchardCategoryIds = await this.resolveOrchardCategoryIds();

    const typeFilter =
      query.productType === "باغی"
        ? orchardCategoryIds.length > 0
          ? inArray(ownerProductRegistrations.categoryId, orchardCategoryIds)
          : sql`0 = 1`
        : orchardCategoryIds.length > 0
          ? and(
              isNotNull(ownerProductRegistrations.categoryId),
              notInArray(ownerProductRegistrations.categoryId, orchardCategoryIds),
            )
          : isNotNull(ownerProductRegistrations.categoryId);

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(
        ownerProductRegistrations.publishedAt,
        listingWindowDays(expiry, "ownerProduct"),
        new Date(),
        ownerProductRegistrations.expiresAt,
      ),
      eq(cities.provinceId, query.provinceId),
      query.cityId != null ? eq(ownerProductRegistrations.cityId, query.cityId) : undefined,
      typeFilter,
      isNotNull(ownerProductRegistrations.categoryId),
    );

    const rows = await this.db.instance
      .select({
        categoryId: ownerProductRegistrations.categoryId,
        categoryName: categories.name,
        listingCount: sql<number>`COUNT(*)`.mapWith(Number),
        weightKgSum: sql<number>`COALESCE(SUM(${weightKgExpr}), 0)`.mapWith(Number),
      })
      .from(ownerProductRegistrations)
      .innerJoin(cities, eq(ownerProductRegistrations.cityId, cities.id))
      .innerJoin(categories, eq(ownerProductRegistrations.categoryId, categories.id))
      .where(where)
      .groupBy(ownerProductRegistrations.categoryId, categories.name);

    const breakdown: ProductAnalyticsBreakdownItem[] = rows
      .filter((row): row is typeof row & { categoryId: number; categoryName: string } => {
        return row.categoryId != null && Boolean(row.categoryName?.trim());
      })
      .map((row) => ({
        categoryId: row.categoryId,
        name: row.categoryName.trim(),
        count: row.listingCount,
        amount: Number((row.weightKgSum / 1000).toFixed(2)),
        area: 0,
      }))
      .filter((row) => row.count > 0)
      .sort((a, b) => b.count - a.count);

    const totalFilteredProducts = breakdown.reduce((sum, item) => sum + item.count, 0);
    const totalAmount = Number(breakdown.reduce((sum, item) => sum + item.amount, 0).toFixed(2));

    const top = breakdown[0] ?? null;

    return {
      datas: breakdown,
      totalFilteredProducts,
      totalArea: 0,
      totalAmount,
      grt: top
        ? {
            name: top.name,
            count: top.count,
            area: top.area,
            amount: top.amount,
          }
        : null,
    };
  }

  private async resolveOrchardCategoryIds(): Promise<number[]> {
    const roots = await this.db.instance
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
      })
      .from(categories)
      .where(
        and(
          eq(categories.domain, "OWNER_PRODUCT"),
          eq(categories.status, "ACTIVE"),
          isNull(categories.parentId),
          isNull(categories.deletedAt),
        ),
      );

    const root =
      roots.find((row) => row.name.trim() === ORCHARD_ROOT_NAME) ??
      roots.find((row) => row.slug === "fruits") ??
      roots.find((row) => {
        const slug = row.slug.toLowerCase();
        const name = row.name.trim();
        return ORCHARD_SLUG_HINTS.some((hint) => slug.includes(hint) || name.includes("باغی"));
      });

    if (!root) return [];
    return resolveCategorySubtreeIds(this.db.instance, "OWNER_PRODUCT", root.id);
  }
}

export const productAnalyticsServiceInstance = new ProductAnalyticsService(dbServiceInstance);
