import { asc, count, eq } from "drizzle-orm";

import { catalogProducts } from "@/config";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { DBService, dbServiceInstance } from "@/core";

import type { CatalogProductListQuerySchemaType } from "@modules/catalog-product/catalog-product.dto";

export class CatalogProductService {
  constructor(private readonly db: DBService) {}

  async listActive(query: CatalogProductListQuerySchemaType) {
    const { page, limit } = query;
    const offset = page * limit;
    const where = eq(catalogProducts.isActive, true);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: catalogProducts.id,
          slug: catalogProducts.slug,
          name: catalogProducts.name,
          description: catalogProducts.description,
          defaultUnit: catalogProducts.defaultUnit,
          sortOrder: catalogProducts.sortOrder,
        })
        .from(catalogProducts)
        .where(where)
        .orderBy(asc(catalogProducts.sortOrder), asc(catalogProducts.name))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(catalogProducts).where(where),
    ]);

    return { data, pagination: buildPagePagination(page, limit, total) };
  }
}

export const catalogProductServiceInstance = new CatalogProductService(dbServiceInstance);
