import { and, asc, count, desc, eq, exists, inArray, isNull } from "drizzle-orm";

import { categories, classifiedListings, classifiedListingMedia, users } from "@/config";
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

import { CLASSIFIED_DETAIL_SELECT, CLASSIFIED_LIST_SELECT } from "@modules/classified-listing/classified-listing.constants";
import type {
  ClassifiedFeedQuerySchemaType,
  ClassifiedMineQuerySchemaType,
  CreateClassifiedListingSchemaType,
  UpdateClassifiedListingSchemaType,
} from "@modules/classified-listing/classified-listing.dto";
import {
  fetchClassifiedCoverMap,
  fetchClassifiedHasVideoSet,
  fetchClassifiedMediaList,
  replaceClassifiedMedia,
} from "@modules/listing/listing-media.utils";
import {
  listingSearchWhere,
  listingVisibilityWhere,
  mergeWhere,
  publishableFeedWhere,
  publishedWithinWhere,
} from "@modules/listing/listing-feed.utils";
import { platformSettingsServiceInstance } from "@modules/platform-settings";

export class ClassifiedListingService {
  constructor(
    private readonly db: DBService,
    private readonly location: LocationService,
  ) {}

  async listFeed(query: ClassifiedFeedQuerySchemaType) {
    const { page, limit, sort, search, categoryId, provinceId, cityId, listingType, publishedWithin, promotion } =
      query;
    const offset = page * limit;
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(classifiedListings),
      listingVisibilityWhere(classifiedListings.publishedAt, expiry.classifiedVisibilityDays),
      listingSearchWhere(classifiedListings.title, search),
      categoryId ? eq(classifiedListings.categoryId, categoryId) : undefined,
      provinceId ? eq(classifiedListings.provinceId, provinceId) : undefined,
      cityId ? eq(classifiedListings.cityId, cityId) : undefined,
      listingType ? eq(classifiedListings.listingType, listingType) : undefined,
      publishedWithinWhere(classifiedListings.publishedAt, publishedWithin),
      promotion === "quick_sale"
        ? quickSaleWhere(classifiedListings)
        : excludeActiveSpecialSaleWhere(classifiedListings, now),
    );

    const orderBy =
      sort === "oldest"
        ? [asc(classifiedListings.publishedAt), asc(classifiedListings.id)]
        : [desc(classifiedListings.publishedAt), desc(classifiedListings.id)];

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(CLASSIFIED_LIST_SELECT)
        .from(classifiedListings)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(classifiedListings).where(where),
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
      publishableFeedWhere(classifiedListings),
      listingVisibilityWhere(classifiedListings.publishedAt, expiry.classifiedVisibilityDays),
      excludeActiveSpecialSaleWhere(classifiedListings, now),
    );

    const rows = await this.db.instance
      .select(CLASSIFIED_LIST_SELECT)
      .from(classifiedListings)
      .where(
        and(
          where,
          exists(
            this.db.instance
              .select({ id: classifiedListingMedia.id })
              .from(classifiedListingMedia)
              .where(
                and(
                  eq(classifiedListingMedia.listingId, classifiedListings.id),
                  eq(classifiedListingMedia.mediaKind, "IMAGE"),
                  isNull(classifiedListingMedia.deletedAt),
                ),
              ),
          ),
        ),
      )
      .orderBy(desc(classifiedListings.publishedAt), desc(classifiedListings.id))
      .limit(limit);

    return this.packLandingList(rows);
  }

  async listSpecialSalesForLanding(limit = 12) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(classifiedListings),
      listingVisibilityWhere(classifiedListings.publishedAt, expiry.classifiedVisibilityDays),
      activeSpecialSaleWhere(classifiedListings, now),
    );

    const rows = await this.db.instance
      .select(CLASSIFIED_LIST_SELECT)
      .from(classifiedListings)
      .where(
        and(
          where,
          exists(
            this.db.instance
              .select({ id: classifiedListingMedia.id })
              .from(classifiedListingMedia)
              .where(
                and(
                  eq(classifiedListingMedia.listingId, classifiedListings.id),
                  eq(classifiedListingMedia.mediaKind, "IMAGE"),
                  isNull(classifiedListingMedia.deletedAt),
                ),
              ),
          ),
        ),
      )
      .orderBy(asc(classifiedListings.promotionUntil), desc(classifiedListings.id))
      .limit(limit);

    return this.packLandingList(rows);
  }

  async countApprovedPublic() {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const where = mergeWhere(
      publishableFeedWhere(classifiedListings),
      listingVisibilityWhere(classifiedListings.publishedAt, expiry.classifiedVisibilityDays),
    );

    const [{ total }] = await this.db.instance.select({ total: count() }).from(classifiedListings).where(where);
    return total;
  }

  async getPublic(id: number) {
    const row = await this.findApprovedRow(id);
    return this.packDetail(row);
  }

  async listMine(userId: number, query: ClassifiedMineQuerySchemaType) {
    const { page, limit, approvalStatus, status } = query;
    const offset = page * limit;

    const where = and(
      eq(classifiedListings.userId, userId),
      isNull(classifiedListings.deletedAt),
      approvalStatus ? eq(classifiedListings.approvalStatus, approvalStatus) : undefined,
      status ? eq(classifiedListings.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(CLASSIFIED_DETAIL_SELECT)
        .from(classifiedListings)
        .where(where)
        .orderBy(desc(classifiedListings.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(classifiedListings).where(where),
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

  async create(userId: number, data: CreateClassifiedListingSchemaType, mediaPaths: string[]) {
    this.assertMediaCount(mediaPaths);

    return this.db.instance.transaction(async (tx) => {
      await this.assertCategory(tx, data.categoryId);
      const city = await this.location.resolveCityInProvince(tx, data.cityId, data.provinceId);
      if (!city) throw new AppError("شهر انتخاب‌شده با استان هم‌خوانی ندارد.", 400);

      const [inserted] = await tx
        .insert(classifiedListings)
        .values({
          userId,
          title: data.title,
          description: data.description,
          listingType: data.listingType,
          price: data.price != null ? toDecimalString(data.price) : null,
          isFixedPrice: data.isFixedPrice,
          isExchangeable: data.isExchangeable,
          discount: data.discount != null ? toDecimalString(data.discount) : null,
          provinceId: city.provinceId,
          cityId: city.cityId,
          categoryId: data.categoryId,
          latitude: data.latitude != null ? toDecimalString(data.latitude) : null,
          longitude: data.longitude != null ? toDecimalString(data.longitude) : null,
          address: data.address,
          district: data.district,
          contactPhone: data.contactPhone,
          attributes: data.attributes,
          status: "INACTIVE",
          approvalStatus: "PENDING",
          publishedAt: new Date(),
        })
        .$returningId();

      assertFound(inserted, ErrorDefinitions.Http.Internal);
      await replaceClassifiedMedia(tx, inserted.id, mediaPaths);

      const row = await this.findRowById(tx, inserted.id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async update(userId: number, id: number, data: UpdateClassifiedListingSchemaType, mediaPaths?: string[]) {
    if (mediaPaths) this.assertMediaCount(mediaPaths);

    return this.db.instance.transaction(async (tx) => {
      const existing = await this.findOwnedRow(id, userId, tx);

      if (data.categoryId != null) await this.assertCategory(tx, data.categoryId);

      let provinceId = existing.provinceId;
      let cityId = existing.cityId;

      if (data.cityId != null || data.provinceId != null) {
        const resolved = await this.location.resolveCityInProvince(
          tx,
          data.cityId ?? existing.cityId,
          data.provinceId ?? existing.provinceId,
        );
        if (!resolved) throw new AppError("شهر انتخاب‌شده با استان هم‌خوانی ندارد.", 400);
        provinceId = resolved.provinceId;
        cityId = resolved.cityId;
      }

      const payload = patchPayload({
        title: data.title,
        description: data.description,
        listingType: data.listingType,
        price: data.price != null ? toDecimalString(data.price) : undefined,
        isFixedPrice: data.isFixedPrice,
        isExchangeable: data.isExchangeable,
        discount: data.discount != null ? toDecimalString(data.discount) : undefined,
        categoryId: data.categoryId,
        latitude: data.latitude != null ? toDecimalString(data.latitude) : undefined,
        longitude: data.longitude != null ? toDecimalString(data.longitude) : undefined,
        address: data.address,
        district: data.district,
        contactPhone: data.contactPhone,
        attributes: data.attributes,
        provinceId,
        cityId,
        approvalStatus: "PENDING" as const,
        status: "INACTIVE" as const,
      });

      if (Object.keys(payload).length > 0) {
        await tx.update(classifiedListings).set(payload).where(eq(classifiedListings.id, id));
      }

      if (mediaPaths) await replaceClassifiedMedia(tx, id, mediaPaths);

      const row = await this.findRowById(tx, id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async remove(userId: number, id: number) {
    await this.db.instance
      .update(classifiedListings)
      .set({ deletedAt: new Date(), status: "INACTIVE" })
      .where(and(eq(classifiedListings.id, id), eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)));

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
      .select(CLASSIFIED_DETAIL_SELECT)
      .from(classifiedListings)
      .where(
        and(
          eq(classifiedListings.id, id),
          publishableFeedWhere(classifiedListings),
          listingVisibilityWhere(classifiedListings.publishedAt, expiry.classifiedVisibilityDays),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findOwnedRow(id: number, userId: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx
      .select(CLASSIFIED_DETAIL_SELECT)
      .from(classifiedListings)
      .where(
        and(eq(classifiedListings.id, id), eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findRowById(tx: DbOrTx, id: number) {
    const [row] = await tx
      .select(CLASSIFIED_DETAIL_SELECT)
      .from(classifiedListings)
      .where(and(eq(classifiedListings.id, id), isNull(classifiedListings.deletedAt)))
      .limit(1);

    return row;
  }

  private async packLandingList<T extends { id: number; cityId: number | null; categoryId: number | null }>(
    rows: T[],
  ) {
    const categoryIds = [...new Set(rows.map((row) => row.categoryId).filter((id): id is number => id != null))];

    const [packed, hasVideoSet, categoryRows] = await Promise.all([
      this.packList(rows),
      fetchClassifiedHasVideoSet(
        this.db.instance,
        rows.map((row) => row.id),
      ),
      categoryIds.length > 0
        ? this.db.instance
            .select({ id: categories.id, name: categories.name })
            .from(categories)
            .where(inArray(categories.id, categoryIds))
        : Promise.resolve([]),
    ]);

    const categoryNameById = new Map(categoryRows.map((row) => [row.id, row.name]));

    return packed
      .filter((row) => row.coverImage != null)
      .map((row) => ({
        ...row,
        hasVideo: hasVideoSet.has(row.id),
        categoryName: row.categoryId != null ? (categoryNameById.get(row.categoryId) ?? null) : null,
      }));
  }

  private async packList<T extends { id: number; cityId: number | null; categoryId?: number | null }>(
    rows: T[],
  ) {
    const categoryIds = [...new Set(rows.map((row) => row.categoryId).filter((id): id is number => id != null))];
    const listingIds = rows.map((row) => row.id);

    const [covers, labels, hasVideoSet, categoryRows] = await Promise.all([
      fetchClassifiedCoverMap(this.db.instance, listingIds),
      this.location.getLabelsByCityIds(
        this.db.instance,
        rows.map((r) => r.cityId).filter((id): id is number => id != null),
      ),
      fetchClassifiedHasVideoSet(this.db.instance, listingIds),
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

  private async packDetail(row: Awaited<ReturnType<typeof this.findRowById>> & object) {
    const [media, labels] = await Promise.all([
      fetchClassifiedMediaList(this.db.instance, row.id),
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

export const classifiedListingServiceInstance = new ClassifiedListingService(dbServiceInstance, locationServiceInstance);
