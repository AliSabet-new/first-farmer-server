import { and, asc, count, desc, eq, inArray, isNull, like, ne, or } from "drizzle-orm";

import {
  businessProfiles,
  catalogProducts,
  categories,
  cities,
  ownerProductRegistrations,
  provinces,
  supplierProductMedia,
  supplierProducts,
} from "@/config";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { ErrorDefinitions, patchPayload, toDecimalString, toPublicStoragePath } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { businessServiceInstance } from "@modules/business";
import { touchBusinessLastActive } from "@modules/business/business-activity.utils";
import { fetchOwnerProductCoverMap } from "@modules/listing/listing-media.utils";

import type {
  CreateSupplierProductSchemaType,
  ListMineSupplierProductsQuerySchemaType,
  ListSupplierProductsQuerySchemaType,
  MatchOwnerProductsQuerySchemaType,
  UpdateSupplierProductSchemaType,
} from "@modules/supplier-product/supplier-product.dto";

export class SupplierProductService {
  constructor(private readonly db: DBService) {}

  async listMine(userId: number, query: ListMineSupplierProductsQuerySchemaType) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(
      userId,
      query.businessId,
    );
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    const rows = await this.db.instance
      .select({
        product: supplierProducts,
        categoryName: categories.name,
        categorySlug: categories.slug,
        catalogName: catalogProducts.name,
        catalogSlug: catalogProducts.slug,
      })
      .from(supplierProducts)
      .leftJoin(categories, eq(supplierProducts.categoryId, categories.id))
      .leftJoin(catalogProducts, eq(supplierProducts.catalogProductId, catalogProducts.id))
      .where(
        and(
          eq(supplierProducts.businessId, business.id),
          isNull(supplierProducts.deletedAt),
          query.status ? eq(supplierProducts.status, query.status) : undefined,
        ),
      )
      .orderBy(desc(supplierProducts.updatedAt), desc(supplierProducts.id));

    const mediaMap = await this.fetchMediaMap(rows.map((row) => row.product.id));
    return rows.map((row) => this.mapProduct(row, mediaMap.get(row.product.id) ?? []));
  }

  async listPublic(query: ListSupplierProductsQuerySchemaType) {
    const { page, limit, businessId, categoryId, status, search } = query;
    const where = and(
      isNull(supplierProducts.deletedAt),
      eq(supplierProducts.status, status ?? "ACTIVE"),
      businessId ? eq(supplierProducts.businessId, businessId) : undefined,
      categoryId ? eq(supplierProducts.categoryId, categoryId) : undefined,
      search
        ? or(
            like(supplierProducts.title, `%${search}%`),
            like(supplierProducts.description, `%${search}%`),
            like(categories.name, `%${search}%`),
          )
        : undefined,
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      eq(businessProfiles.kind, "SUPPLIER"),
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          product: supplierProducts,
          categoryName: categories.name,
          categorySlug: categories.slug,
          catalogName: catalogProducts.name,
          catalogSlug: catalogProducts.slug,
          businessName: businessProfiles.name,
          businessSlug: businessProfiles.slug,
        })
        .from(supplierProducts)
        .innerJoin(businessProfiles, eq(supplierProducts.businessId, businessProfiles.id))
        .leftJoin(categories, eq(supplierProducts.categoryId, categories.id))
        .leftJoin(catalogProducts, eq(supplierProducts.catalogProductId, catalogProducts.id))
        .where(where)
        .orderBy(desc(supplierProducts.publishedAt), desc(supplierProducts.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(supplierProducts)
        .innerJoin(businessProfiles, eq(supplierProducts.businessId, businessProfiles.id))
        .leftJoin(categories, eq(supplierProducts.categoryId, categories.id))
        .where(where),
    ]);

    const mediaMap = await this.fetchMediaMap(rows.map((row) => row.product.id));

    return {
      data: rows.map((row) => ({
        ...this.mapProduct(row, mediaMap.get(row.product.id) ?? []),
        business: {
          id: row.product.businessId,
          name: row.businessName,
          slug: row.businessSlug,
        },
      })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getById(id: number, opts?: { publicOnly?: boolean }) {
    const [row] = await this.db.instance
      .select({
        product: supplierProducts,
        categoryName: categories.name,
        categorySlug: categories.slug,
        catalogName: catalogProducts.name,
        catalogSlug: catalogProducts.slug,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
        businessStatus: businessProfiles.status,
        businessKind: businessProfiles.kind,
      })
      .from(supplierProducts)
      .innerJoin(businessProfiles, eq(supplierProducts.businessId, businessProfiles.id))
      .leftJoin(categories, eq(supplierProducts.categoryId, categories.id))
      .leftJoin(catalogProducts, eq(supplierProducts.catalogProductId, catalogProducts.id))
      .where(and(eq(supplierProducts.id, id), isNull(supplierProducts.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    if (
      opts?.publicOnly &&
      (row.product.status !== "ACTIVE" ||
        row.businessStatus !== "ACTIVE" ||
        row.businessKind !== "SUPPLIER")
    ) {
      throw new AppError(...ErrorDefinitions.Resource.NotFound);
    }

    const mediaMap = await this.fetchMediaMap([row.product.id]);
    return {
      ...this.mapProduct(row, mediaMap.get(row.product.id) ?? []),
      business: {
        id: row.product.businessId,
        name: row.businessName,
        slug: row.businessSlug,
      },
    };
  }

  async create(userId: number, data: CreateSupplierProductSchemaType, mediaPaths: string[] = []) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(
      userId,
      data.businessId,
    );
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.assertCategory(data.categoryId);
    if (data.catalogProductId != null) {
      await this.assertCatalogProductActive(data.catalogProductId);
    }
    this.assertCapacityPair(data.capacityAmount, data.capacityUnit, data.capacityPeriod);

    const priceUnit = data.priceUnit ?? data.unit ?? "TON";
    const minOrderUnit = data.minOrderUnit ?? data.unit ?? priceUnit;

    const [inserted] = await this.db.instance
      .insert(supplierProducts)
      .values({
        businessId: business.id,
        categoryId: data.categoryId,
        catalogProductId: data.catalogProductId ?? null,
        title: data.title.trim(),
        description: data.description?.trim() || null,
        unit: priceUnit,
        basePrice: toDecimalString(data.basePrice) ?? null,
        priceUnit,
        minOrderQty: toDecimalString(data.minOrderQty) ?? null,
        minOrderUnit,
        capacityAmount: toDecimalString(data.capacityAmount) ?? null,
        capacityUnit: data.capacityUnit ?? null,
        capacityPeriod: data.capacityPeriod ?? null,
        capacityNotes: data.capacityNotes?.trim() || null,
        seasonalityNotes: data.seasonalityNotes?.trim() || null,
        packagingNotes: data.packagingNotes?.trim() || null,
        status: data.status ?? "ACTIVE",
        publishedAt: new Date(),
      })
      .$returningId();

    if (mediaPaths.length) {
      await this.db.instance.insert(supplierProductMedia).values(
        mediaPaths.slice(0, 12).map((filePath, index) => ({
          supplierProductId: inserted.id,
          filePath,
          mediaKind: "IMAGE" as const,
          sortOrder: index,
        })),
      );
    }

    await touchBusinessLastActive(this.db.instance, business.id);
    return this.getOwned(inserted.id, business.id);
  }

  async getMineOne(userId: number, id: number, businessId?: number) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId, businessId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }
    return this.getOwned(id, business.id);
  }

  async update(
    userId: number,
    id: number,
    data: UpdateSupplierProductSchemaType,
    mediaPaths: string[] = [],
  ) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(
      userId,
      data.businessId,
    );
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.getOwned(id, business.id);

    if (data.categoryId !== undefined) {
      await this.assertCategory(data.categoryId);
    }
    if (data.catalogProductId !== undefined && data.catalogProductId != null) {
      await this.assertCatalogProductActive(data.catalogProductId);
    }

    const clearCapacity = data.capacityAmount === null;
    if (!clearCapacity) {
      this.assertCapacityPair(data.capacityAmount, data.capacityUnit, data.capacityPeriod);
    }

    if (data.keptMediaIds !== undefined || mediaPaths.length > 0) {
      const keptCount = data.keptMediaIds?.length ?? 0;
      const newCount = mediaPaths.length;
      if (keptCount + newCount < 1 || keptCount + newCount > 12) {
        throw new AppError("تعداد تصاویر باید بین ۱ تا ۱۲ باشد.", 400);
      }
    }

    const clearBasePrice = data.basePrice === null;
    const priceUnit =
      data.priceUnit !== undefined
        ? data.priceUnit
        : data.unit !== undefined
          ? data.unit
          : undefined;
    const minOrderUnit =
      data.minOrderUnit !== undefined
        ? data.minOrderUnit
        : data.unit !== undefined
          ? data.unit
          : undefined;
    const payload = patchPayload({
      categoryId: data.categoryId,
      catalogProductId: data.catalogProductId,
      title: data.title?.trim(),
      description: data.description === undefined ? undefined : data.description?.trim() || null,
      unit: priceUnit,
      priceUnit,
      basePrice: clearBasePrice
        ? null
        : data.basePrice !== undefined
          ? toDecimalString(data.basePrice)
          : undefined,
      minOrderQty: data.minOrderQty !== undefined ? toDecimalString(data.minOrderQty) : undefined,
      minOrderUnit,
      capacityAmount: clearCapacity
        ? null
        : data.capacityAmount !== undefined
          ? toDecimalString(data.capacityAmount)
          : undefined,
      capacityUnit: clearCapacity ? null : data.capacityUnit,
      capacityPeriod: clearCapacity ? null : data.capacityPeriod,
      capacityNotes: data.capacityNotes === undefined ? undefined : data.capacityNotes?.trim() || null,
      seasonalityNotes:
        data.seasonalityNotes === undefined ? undefined : data.seasonalityNotes?.trim() || null,
      packagingNotes: data.packagingNotes === undefined ? undefined : data.packagingNotes?.trim() || null,
      status: data.status,
      publishedAt: data.status === "ACTIVE" ? new Date() : undefined,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(supplierProducts).set(payload).where(eq(supplierProducts.id, id));
    }

    if (data.keptMediaIds !== undefined || mediaPaths.length > 0) {
      await this.mergeMedia(id, data.keptMediaIds ?? [], mediaPaths);
    }

    await touchBusinessLastActive(this.db.instance, business.id);
    return this.getOwned(id, business.id);
  }

  async setVisibility(
    userId: number,
    id: number,
    status: "ACTIVE" | "INACTIVE",
    businessId?: number,
  ) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId, businessId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.getOwned(id, business.id);
    await this.db.instance
      .update(supplierProducts)
      .set({
        status,
        publishedAt: status === "ACTIVE" ? new Date() : undefined,
      })
      .where(eq(supplierProducts.id, id));

    await touchBusinessLastActive(this.db.instance, business.id);
    return this.getOwned(id, business.id);
  }

  async remove(userId: number, id: number, businessId?: number) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId, businessId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.getOwned(id, business.id);
    await this.db.instance
      .update(supplierProducts)
      .set({ deletedAt: new Date(), status: "INACTIVE" })
      .where(eq(supplierProducts.id, id));

    await touchBusinessLastActive(this.db.instance, business.id);
    return { id, deleted: true };
  }

  async addMedia(userId: number, id: number, mediaPaths: string[], businessId?: number) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId, businessId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.getOwned(id, business.id);
    if (!mediaPaths.length) return this.getOwned(id, business.id);

    const [{ total }] = await this.db.instance
      .select({ total: count() })
      .from(supplierProductMedia)
      .where(and(eq(supplierProductMedia.supplierProductId, id), isNull(supplierProductMedia.deletedAt)));

    const remaining = Math.max(0, 12 - Number(total));
    const paths = mediaPaths.slice(0, remaining);
    if (!paths.length) {
      throw new AppError("حداکثر ۱۲ تصویر برای هر محصول مجاز است.", 400);
    }

    await this.db.instance.insert(supplierProductMedia).values(
      paths.map((filePath, index) => ({
        supplierProductId: id,
        filePath,
        mediaKind: "IMAGE" as const,
        sortOrder: Number(total) + index,
      })),
    );

    await touchBusinessLastActive(this.db.instance, business.id);
    return this.getOwned(id, business.id);
  }

  async removeMedia(userId: number, id: number, mediaId: number, businessId?: number) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(userId, businessId);
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    await this.getOwned(id, business.id);

    const [media] = await this.db.instance
      .select({ id: supplierProductMedia.id })
      .from(supplierProductMedia)
      .where(
        and(
          eq(supplierProductMedia.id, mediaId),
          eq(supplierProductMedia.supplierProductId, id),
          isNull(supplierProductMedia.deletedAt),
        ),
      )
      .limit(1);

    if (!media) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    await this.db.instance
      .update(supplierProductMedia)
      .set({ deletedAt: new Date() })
      .where(eq(supplierProductMedia.id, mediaId));

    return this.getOwned(id, business.id);
  }

  /**
   * Suggest owner products in categories this supplier works on —
   * foundation for buy-side matching (farmer harvest → supplier interest).
   */
  async listMatchingOwnerProducts(userId: number, query: MatchOwnerProductsQuerySchemaType) {
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(
      userId,
      query.businessId,
    );
    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    const categoryRows = await this.db.instance
      .selectDistinct({ categoryId: supplierProducts.categoryId })
      .from(supplierProducts)
      .where(
        and(
          eq(supplierProducts.businessId, business.id),
          eq(supplierProducts.status, "ACTIVE"),
          isNull(supplierProducts.deletedAt),
          query.categoryId ? eq(supplierProducts.categoryId, query.categoryId) : undefined,
        ),
      );

    const categoryIds = categoryRows
      .map((row) => row.categoryId)
      .filter((id): id is number => typeof id === "number" && id > 0);

    if (!categoryIds.length) {
      return [];
    }

    const rows = await this.db.instance
      .select({
        id: ownerProductRegistrations.id,
        title: ownerProductRegistrations.title,
        price: ownerProductRegistrations.price,
        weight: ownerProductRegistrations.weight,
        weightUnit: ownerProductRegistrations.weightUnit,
        categoryId: ownerProductRegistrations.categoryId,
        categoryName: categories.name,
        cityName: cities.name,
        provinceName: provinces.name,
        processStatus: ownerProductRegistrations.processStatus,
        publishedAt: ownerProductRegistrations.publishedAt,
      })
      .from(ownerProductRegistrations)
      .leftJoin(categories, eq(ownerProductRegistrations.categoryId, categories.id))
      .leftJoin(cities, eq(ownerProductRegistrations.cityId, cities.id))
      .leftJoin(provinces, eq(cities.provinceId, provinces.id))
      .where(
        and(
          inArray(ownerProductRegistrations.categoryId, categoryIds),
          eq(ownerProductRegistrations.status, "ACTIVE"),
          eq(ownerProductRegistrations.approvalStatus, "APPROVED"),
          isNull(ownerProductRegistrations.deletedAt),
          ne(ownerProductRegistrations.userId, userId),
          query.provinceId ? eq(cities.provinceId, query.provinceId) : undefined,
        ),
      )
      .orderBy(desc(ownerProductRegistrations.publishedAt), desc(ownerProductRegistrations.id))
      .limit(query.limit);

    const covers = await fetchOwnerProductCoverMap(
      this.db.instance,
      rows.map((row) => row.id),
    );

    return rows.map((row) => ({
      id: row.id,
      title: row.title ?? "بدون عنوان",
      price: row.price,
      weight: row.weight,
      weightUnit: row.weightUnit,
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      cityName: row.cityName,
      provinceName: row.provinceName,
      processStatus: row.processStatus,
      publishedAt: row.publishedAt,
      coverImage: toPublicStoragePath(covers.get(row.id)?.filePath ?? null),
      matchReason: "CATEGORY",
    }));
  }

  async assertOwnedActiveProduct(businessId: number, supplierProductId: number) {
    const [row] = await this.db.instance
      .select({
        id: supplierProducts.id,
        businessId: supplierProducts.businessId,
        title: supplierProducts.title,
        unit: supplierProducts.unit,
        basePrice: supplierProducts.basePrice,
        priceUnit: supplierProducts.priceUnit,
        minOrderQty: supplierProducts.minOrderQty,
        minOrderUnit: supplierProducts.minOrderUnit,
        capacityAmount: supplierProducts.capacityAmount,
        capacityUnit: supplierProducts.capacityUnit,
        status: supplierProducts.status,
      })
      .from(supplierProducts)
      .where(
        and(
          eq(supplierProducts.id, supplierProductId),
          eq(supplierProducts.businessId, businessId),
          eq(supplierProducts.status, "ACTIVE"),
          isNull(supplierProducts.deletedAt),
        ),
      )
      .limit(1);

    if (!row) {
      throw new AppError("محصول انتخاب‌شده در ویترین تامین‌کننده یافت نشد.", 404);
    }

    return row;
  }

  private async getOwned(id: number, businessId: number) {
    const [row] = await this.db.instance
      .select({
        product: supplierProducts,
        categoryName: categories.name,
        categorySlug: categories.slug,
        catalogName: catalogProducts.name,
        catalogSlug: catalogProducts.slug,
      })
      .from(supplierProducts)
      .leftJoin(categories, eq(supplierProducts.categoryId, categories.id))
      .leftJoin(catalogProducts, eq(supplierProducts.catalogProductId, catalogProducts.id))
      .where(
        and(
          eq(supplierProducts.id, id),
          eq(supplierProducts.businessId, businessId),
          isNull(supplierProducts.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    const mediaMap = await this.fetchMediaMap([id]);
    return this.mapProduct(row, mediaMap.get(id) ?? []);
  }

  private mapProduct(
    row: {
      product: typeof supplierProducts.$inferSelect;
      categoryName: string | null;
      categorySlug: string | null;
      catalogName: string | null;
      catalogSlug: string | null;
    },
    media: Array<{ id: number; filePath: string; mediaKind: string; sortOrder: number }>,
  ) {
    const product = row.product;
    return {
      id: product.id,
      businessId: product.businessId,
      categoryId: product.categoryId,
      catalogProductId: product.catalogProductId,
      title: product.title,
      description: product.description,
      unit: product.priceUnit ?? product.unit,
      priceUnit: product.priceUnit ?? product.unit,
      basePrice: product.basePrice,
      minOrderQty: product.minOrderQty,
      minOrderUnit: product.minOrderUnit ?? product.unit,
      capacityAmount: product.capacityAmount,
      capacityUnit: product.capacityUnit,
      capacityPeriod: product.capacityPeriod,
      capacityNotes: product.capacityNotes,
      seasonalityNotes: product.seasonalityNotes,
      packagingNotes: product.packagingNotes,
      status: product.status,
      publishedAt: product.publishedAt,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      priceOnRequest: true as const,
      kind: "SUPPLIER_CATALOG" as const,
      category: product.categoryId
        ? { id: product.categoryId, name: row.categoryName, slug: row.categorySlug }
        : null,
      catalogProduct: product.catalogProductId
        ? { id: product.catalogProductId, name: row.catalogName, slug: row.catalogSlug }
        : null,
      media: media.map((item) => ({
        id: item.id,
        filePath: toPublicStoragePath(item.filePath) ?? item.filePath,
        mediaKind: item.mediaKind,
        sortOrder: item.sortOrder,
      })),
      coverImage: media[0] ? toPublicStoragePath(media[0].filePath) ?? media[0].filePath : null,
    };
  }

  private async fetchMediaMap(productIds: number[]) {
    const map = new Map<number, Array<{ id: number; filePath: string; mediaKind: string; sortOrder: number }>>();
    if (!productIds.length) return map;

    const rows = await this.db.instance
      .select({
        id: supplierProductMedia.id,
        supplierProductId: supplierProductMedia.supplierProductId,
        filePath: supplierProductMedia.filePath,
        mediaKind: supplierProductMedia.mediaKind,
        sortOrder: supplierProductMedia.sortOrder,
      })
      .from(supplierProductMedia)
      .where(
        and(inArray(supplierProductMedia.supplierProductId, productIds), isNull(supplierProductMedia.deletedAt)),
      )
      .orderBy(asc(supplierProductMedia.sortOrder), asc(supplierProductMedia.id));

    for (const row of rows) {
      const list = map.get(row.supplierProductId) ?? [];
      list.push({
        id: row.id,
        filePath: row.filePath,
        mediaKind: row.mediaKind,
        sortOrder: row.sortOrder,
      });
      map.set(row.supplierProductId, list);
    }

    return map;
  }

  private async assertCategory(categoryId: number) {
    const [row] = await this.db.instance
      .select({ id: categories.id, domain: categories.domain, status: categories.status })
      .from(categories)
      .where(and(eq(categories.id, categoryId), isNull(categories.deletedAt)))
      .limit(1);

    if (!row || row.status !== "ACTIVE") {
      throw new AppError("دسته‌بندی یافت نشد.", 404);
    }

    // Owner-product categories are the shared taxonomy for matching farmers ↔ suppliers.
    if (row.domain !== "OWNER_PRODUCT") {
      throw new AppError("برای محصولات تامین‌کننده از دسته‌بندی محصولات استفاده کنید.", 400);
    }
  }

  private async assertCatalogProductActive(catalogProductId: number) {
    const [row] = await this.db.instance
      .select({ id: catalogProducts.id })
      .from(catalogProducts)
      .where(and(eq(catalogProducts.id, catalogProductId), eq(catalogProducts.isActive, true)))
      .limit(1);

    if (!row) throw new AppError("محصول کاتالوگ یافت نشد.", 404);
  }

  private assertCapacityPair(
    amount?: number | null,
    unit?: string | null,
    period?: string | null,
  ) {
    if (amount != null && (!unit || !period)) {
      throw new AppError("برای ظرفیت، واحد و دوره زمانی الزامی است.", 400);
    }
  }

  private async mergeMedia(productId: number, keptMediaIds: number[], newMediaPaths: string[]) {
    const existing = await this.db.instance
      .select({
        id: supplierProductMedia.id,
        filePath: supplierProductMedia.filePath,
      })
      .from(supplierProductMedia)
      .where(
        and(eq(supplierProductMedia.supplierProductId, productId), isNull(supplierProductMedia.deletedAt)),
      )
      .orderBy(asc(supplierProductMedia.sortOrder), asc(supplierProductMedia.id));

    const keptRows = keptMediaIds.map((mediaId) => {
      const row = existing.find((item) => item.id === mediaId);
      if (!row) throw new AppError("تصویر انتخاب‌شده معتبر نیست.", 400);
      return row;
    });

    const total = keptRows.length + newMediaPaths.length;
    if (total < 1 || total > 12) {
      throw new AppError("تعداد تصاویر باید بین ۱ تا ۱۲ باشد.", 400);
    }

    const keptSet = new Set(keptMediaIds);
    const idsToDelete = existing.map((item) => item.id).filter((mediaId) => !keptSet.has(mediaId));
    if (idsToDelete.length > 0) {
      await this.db.instance
        .update(supplierProductMedia)
        .set({ deletedAt: new Date() })
        .where(inArray(supplierProductMedia.id, idsToDelete));
    }

    for (let index = 0; index < keptRows.length; index += 1) {
      await this.db.instance
        .update(supplierProductMedia)
        .set({ sortOrder: index })
        .where(eq(supplierProductMedia.id, keptRows[index]!.id));
    }

    if (newMediaPaths.length > 0) {
      await this.db.instance.insert(supplierProductMedia).values(
        newMediaPaths.map((filePath, index) => ({
          supplierProductId: productId,
          filePath,
          mediaKind: "IMAGE" as const,
          sortOrder: keptRows.length + index,
        })),
      );
    }
  }
}

export const supplierProductServiceInstance = new SupplierProductService(dbServiceInstance);
