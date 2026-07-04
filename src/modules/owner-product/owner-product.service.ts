import { and, asc, count, desc, eq, exists, inArray, isNull } from "drizzle-orm";

import { categories, cities, ownerProductRegistrationMedia, ownerProductRegistrations } from "@/config";
import { assertFound, ErrorDefinitions, patchPayload, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { LocationService, locationServiceInstance } from "@modules/location";
import {
  activeSpecialSaleWhere,
  enrichListingPromotion,
  excludeActiveSpecialSaleWhere,
  quickSaleWhere,
} from "@modules/listing-promotion";

import { OWNER_PRODUCT_DETAIL_SELECT, OWNER_PRODUCT_LIST_SELECT } from "@modules/owner-product/owner-product.constants";
import type {
  CreateOwnerProductSchemaType,
  OwnerProductFeedQuerySchemaType,
  OwnerProductMineQuerySchemaType,
  UpdateOwnerProductSchemaType,
} from "@modules/owner-product/owner-product.dto";
import {
  fetchOwnerProductCoverMap,
  fetchOwnerProductHasVideoSet,
  fetchOwnerProductMediaList,
  replaceOwnerProductMedia,
} from "@modules/listing/listing-media.utils";
import {
  listingSearchWhere,
  listingVisibilityWhere,
  mergeWhere,
  publishableFeedWhere,
  publishedWithinWhere,
} from "@modules/listing/listing-feed.utils";
import { platformSettingsServiceInstance } from "@modules/platform-settings";

export class OwnerProductService {
  constructor(
    private readonly db: DBService,
    private readonly location: LocationService,
  ) {}

  async listFeed(query: OwnerProductFeedQuerySchemaType) {
    const { page, limit, sort, search, categoryId, provinceId, cityId, publishedWithin, promotion } = query;
    const offset = page * limit;
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(ownerProductRegistrations.publishedAt, expiry.ownerProductVisibilityDays),
      listingSearchWhere(ownerProductRegistrations.title, search),
      categoryId ? eq(ownerProductRegistrations.categoryId, categoryId) : undefined,
      cityId ? eq(ownerProductRegistrations.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      publishedWithinWhere(ownerProductRegistrations.publishedAt, publishedWithin),
      promotion === "quick_sale"
        ? quickSaleWhere(ownerProductRegistrations)
        : excludeActiveSpecialSaleWhere(ownerProductRegistrations, now),
    );

    const orderBy =
      sort === "oldest"
        ? [asc(ownerProductRegistrations.publishedAt), asc(ownerProductRegistrations.id)]
        : [desc(ownerProductRegistrations.publishedAt), desc(ownerProductRegistrations.id)];

    const baseQuery = this.db.instance
      .select(OWNER_PRODUCT_LIST_SELECT)
      .from(ownerProductRegistrations)
      .leftJoin(cities, eq(ownerProductRegistrations.cityId, cities.id));

    const countQuery = this.db.instance
      .select({ total: count() })
      .from(ownerProductRegistrations)
      .leftJoin(cities, eq(ownerProductRegistrations.cityId, cities.id));

    const [rows, [{ total }]] = await Promise.all([
      baseQuery
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
        .offset(offset),
      countQuery.where(where),
    ]);

    return {
      data: await this.packList(rows),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listRecentForLanding(limit = 8) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(ownerProductRegistrations.publishedAt, expiry.ownerProductVisibilityDays),
      excludeActiveSpecialSaleWhere(ownerProductRegistrations, now),
    );

    const rows = await this.db.instance
      .select(OWNER_PRODUCT_LIST_SELECT)
      .from(ownerProductRegistrations)
      .where(
        and(
          where,
          exists(
            this.db.instance
              .select({ id: ownerProductRegistrationMedia.id })
              .from(ownerProductRegistrationMedia)
              .where(
                and(
                  eq(ownerProductRegistrationMedia.registrationId, ownerProductRegistrations.id),
                  eq(ownerProductRegistrationMedia.mediaKind, "IMAGE"),
                  isNull(ownerProductRegistrationMedia.deletedAt),
                ),
              ),
          ),
        ),
      )
      .orderBy(desc(ownerProductRegistrations.publishedAt), desc(ownerProductRegistrations.id))
      .limit(limit);

    return this.packLandingList(rows);
  }

  async listSpecialSalesForLanding(limit = 12) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(ownerProductRegistrations.publishedAt, expiry.ownerProductVisibilityDays),
      activeSpecialSaleWhere(ownerProductRegistrations, now),
    );

    const rows = await this.db.instance
      .select(OWNER_PRODUCT_LIST_SELECT)
      .from(ownerProductRegistrations)
      .where(
        and(
          where,
          exists(
            this.db.instance
              .select({ id: ownerProductRegistrationMedia.id })
              .from(ownerProductRegistrationMedia)
              .where(
                and(
                  eq(ownerProductRegistrationMedia.registrationId, ownerProductRegistrations.id),
                  eq(ownerProductRegistrationMedia.mediaKind, "IMAGE"),
                  isNull(ownerProductRegistrationMedia.deletedAt),
                ),
              ),
          ),
        ),
      )
      .orderBy(asc(ownerProductRegistrations.promotionUntil), desc(ownerProductRegistrations.id))
      .limit(limit);

    return this.packLandingList(rows);
  }

  async countApprovedPublic() {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(ownerProductRegistrations.publishedAt, expiry.ownerProductVisibilityDays),
    );

    const [{ total }] = await this.db.instance.select({ total: count() }).from(ownerProductRegistrations).where(where);

    return total;
  }

  async getPublic(id: number) {
    const row = await this.findApprovedRow(id);
    return this.packDetail(row);
  }

  async listMine(userId: number, query: OwnerProductMineQuerySchemaType) {
    const { page, limit, approvalStatus, status } = query;
    const offset = page * limit;

    const where = and(
      eq(ownerProductRegistrations.userId, userId),
      isNull(ownerProductRegistrations.deletedAt),
      approvalStatus ? eq(ownerProductRegistrations.approvalStatus, approvalStatus) : undefined,
      status ? eq(ownerProductRegistrations.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(OWNER_PRODUCT_DETAIL_SELECT)
        .from(ownerProductRegistrations)
        .where(where)
        .orderBy(desc(ownerProductRegistrations.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(ownerProductRegistrations).where(where),
    ]);

    return {
      data: await this.packList(rows),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getMine(userId: number, id: number) {
    const row = await this.findOwnedRow(id, userId);
    return this.packDetail(row);
  }

  async create(userId: number, data: CreateOwnerProductSchemaType, mediaPaths: string[]) {
    this.assertMediaCount(mediaPaths);

    return this.db.instance.transaction(async (tx) => {
      await this.assertCategory(tx, data.categoryId);
      const city = await this.location.resolveCity(tx, data.cityId);
      if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);

      const [inserted] = await tx
        .insert(ownerProductRegistrations)
        .values({
          userId,
          title: data.title,
          description: data.description,
          phone: data.phone,
          categoryId: data.categoryId,
          cityId: city.cityId,
          price: toDecimalString(data.price) ?? "0",
          weight: data.weight != null ? toDecimalString(data.weight) : null,
          isFixedPrice: data.isFixedPrice,
          isExchangeable: data.isExchangeable,
          discount: data.discount != null ? toDecimalString(data.discount) : null,
          latitude: data.latitude != null ? toDecimalString(data.latitude) : null,
          longitude: data.longitude != null ? toDecimalString(data.longitude) : null,
          address: data.address,
          district: data.district,
          plantedAt: data.plantedAt,
          harvestedAt: data.harvestedAt,
          status: "INACTIVE",
          approvalStatus: "PENDING",
          publishedAt: new Date(),
        })
        .$returningId();

      assertFound(inserted, ErrorDefinitions.Http.Internal);
      await replaceOwnerProductMedia(tx, inserted.id, mediaPaths);

      const row = await this.findRowById(tx, inserted.id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async update(userId: number, id: number, data: UpdateOwnerProductSchemaType, mediaPaths?: string[]) {
    if (mediaPaths) this.assertMediaCount(mediaPaths);

    return this.db.instance.transaction(async (tx) => {
      const existing = await this.findOwnedRow(id, userId, tx);

      if (data.categoryId != null) await this.assertCategory(tx, data.categoryId);

      let cityId = existing.cityId;
      if (data.cityId != null) {
        const city = await this.location.resolveCity(tx, data.cityId);
        if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);
        cityId = city.cityId;
      }

      const payload = patchPayload({
        title: data.title,
        description: data.description,
        phone: data.phone,
        categoryId: data.categoryId,
        cityId,
        price: data.price !== undefined ? (toDecimalString(data.price) ?? "0") : undefined,
        weight: data.weight !== undefined ? toDecimalString(data.weight) : undefined,
        isFixedPrice: data.isFixedPrice,
        isExchangeable: data.isExchangeable,
        discount: data.discount !== undefined ? toDecimalString(data.discount) : undefined,
        latitude: data.latitude !== undefined ? toDecimalString(data.latitude) : undefined,
        longitude: data.longitude !== undefined ? toDecimalString(data.longitude) : undefined,
        address: data.address,
        district: data.district,
        plantedAt: data.plantedAt,
        harvestedAt: data.harvestedAt,
        approvalStatus: "PENDING" as const,
        status: "INACTIVE" as const,
      });

      if (Object.keys(payload).length > 0) {
        await tx.update(ownerProductRegistrations).set(payload).where(eq(ownerProductRegistrations.id, id));
      }

      if (mediaPaths) await replaceOwnerProductMedia(tx, id, mediaPaths);

      const row = await this.findRowById(tx, id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async remove(userId: number, id: number) {
    await this.db.instance
      .update(ownerProductRegistrations)
      .set({ deletedAt: new Date(), status: "INACTIVE" })
      .where(
        and(
          eq(ownerProductRegistrations.id, id),
          eq(ownerProductRegistrations.userId, userId),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      );

    return { id, deleted: true };
  }

  private assertMediaCount(mediaPaths: string[]) {
    if (mediaPaths.length < 1 || mediaPaths.length > 10) {
      throw new AppError("حداقل ۱ و حداکثر ۱۰ تصویر الزامی است.", 400);
    }
  }

  private async assertCategory(tx: DbOrTx, categoryId: number) {
    const [row] = await tx
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.domain, "CLASSIFIED"), isNull(categories.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("دسته‌بندی انتخاب‌شده معتبر نیست.", 400);
  }

  private async findApprovedRow(id: number) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");

    const [row] = await this.db.instance
      .select(OWNER_PRODUCT_DETAIL_SELECT)
      .from(ownerProductRegistrations)
      .where(
        and(
          eq(ownerProductRegistrations.id, id),
          publishableFeedWhere(ownerProductRegistrations),
          listingVisibilityWhere(ownerProductRegistrations.publishedAt, expiry.ownerProductVisibilityDays),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findOwnedRow(id: number, userId: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx
      .select(OWNER_PRODUCT_DETAIL_SELECT)
      .from(ownerProductRegistrations)
      .where(
        and(
          eq(ownerProductRegistrations.id, id),
          eq(ownerProductRegistrations.userId, userId),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findRowById(tx: DbOrTx, id: number) {
    const [row] = await tx
      .select(OWNER_PRODUCT_DETAIL_SELECT)
      .from(ownerProductRegistrations)
      .where(and(eq(ownerProductRegistrations.id, id), isNull(ownerProductRegistrations.deletedAt)))
      .limit(1);

    return row;
  }

  private async packLandingList<T extends { id: number; cityId: number | null }>(rows: T[]) {
    const [packed, hasVideoSet] = await Promise.all([
      this.packList(rows),
      fetchOwnerProductHasVideoSet(
        this.db.instance,
        rows.map((row) => row.id),
      ),
    ]);

    return packed
      .filter((row) => row.coverImage != null)
      .map((row) => ({
        ...row,
        hasVideo: hasVideoSet.has(row.id),
      }));
  }

  private async packList<T extends { id: number; cityId: number | null; categoryId?: number | null }>(
    rows: T[],
  ) {
    const categoryIds = [...new Set(rows.map((row) => row.categoryId).filter((id): id is number => id != null))];
    const registrationIds = rows.map((row) => row.id);

    const [covers, labels, hasVideoSet, categoryRows] = await Promise.all([
      fetchOwnerProductCoverMap(this.db.instance, registrationIds),
      this.location.getLabelsByCityIds(
        this.db.instance,
        rows.map((r) => r.cityId).filter((id): id is number => id != null),
      ),
      fetchOwnerProductHasVideoSet(this.db.instance, registrationIds),
      categoryIds.length > 0
        ? this.db.instance
            .select({ id: categories.id, name: categories.name })
            .from(categories)
            .where(inArray(categories.id, categoryIds))
        : Promise.resolve([]),
    ]);

    const categoryNameById = new Map(categoryRows.map((row) => [row.id, row.name]));

    return rows.map((row) => {
      const cover = covers.get(row.id);
      const location = row.cityId != null ? labels.get(row.cityId) : undefined;
      return enrichListingPromotion({
        ...row,
        coverImage: cover?.filePath ?? null,
        cityName: location?.cityName ?? null,
        provinceName: location?.provinceName ?? null,
        locationLabel: location?.label ?? null,
        hasVideo: hasVideoSet.has(row.id),
        categoryName: row.categoryId != null ? (categoryNameById.get(row.categoryId) ?? null) : null,
      });
    });
  }

  private async packDetail(row: NonNullable<Awaited<ReturnType<typeof this.findRowById>>>) {
    const [media, labels] = await Promise.all([
      fetchOwnerProductMediaList(this.db.instance, row.id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
    ]);

    const location = row.cityId != null ? labels.get(row.cityId) : undefined;

    return {
      ...row,
      media,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      locationLabel: location?.label ?? null,
    };
  }
}

export const ownerProductServiceInstance = new OwnerProductService(dbServiceInstance, locationServiceInstance);
