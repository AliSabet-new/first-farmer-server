import { and, asc, count, desc, eq, exists, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { categories, classifiedListings, classifiedListingMedia, listingReviews, users } from "@/config";
import { assertFound, ErrorDefinitions, patchPayload, toDecimalString } from "@/common";
import { resolveListingContactPhone, publicReviewPhoneTail } from "@/common/utils/phone";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { assertUserIdNotBlocked } from "@modules/blocked-phone/blocked-phone.service";
import { LocationService, locationServiceInstance } from "@modules/location";
import {
  activeSpecialSaleWhere,
  enrichListingPromotion,
  excludeActivePromotionWhere,
  excludeActiveSpecialSaleWhere,
  promotionPinOrder,
  quickSaleWhere,
} from "@modules/listing-promotion";

import { CLASSIFIED_DETAIL_SELECT, CLASSIFIED_LIST_SELECT } from "@modules/classified-listing/classified-listing.constants";
import type {
  ClassifiedFeedQuerySchemaType,
  ClassifiedMineQuerySchemaType,
  CreateClassifiedListingSchemaType,
  UpdateClassifiedListingSchemaType,
} from "@modules/classified-listing/classified-listing.dto";
import type { CreateClassifiedReviewSchemaType } from "@modules/classified-listing/classified-listing-review.dto";
import {
  fetchClassifiedCoverMap,
  fetchClassifiedHasVideoSet,
  fetchClassifiedImageCountMap,
  fetchClassifiedMediaList,
  mergeClassifiedMedia,
  replaceClassifiedMedia,
} from "@modules/listing/listing-media.utils";
import { allocateListingOrderCode } from "@modules/listing/listing-order-code.utils";
import { videoServiceInstance } from "@modules/video";
import {
  isListingVisibilityExpired,
  listingCategoryWhere,
  listingRecencyOrder,
  listingWordSearchWhere,
  listingVisibilityMeta,
  listingVisibilityWhere,
  mergeWhere,
  publishableFeedWhere,
  publishedWithinWhere,
} from "@modules/listing/listing-feed.utils";
import {
  archiveListingPatch,
  assertArchivable,
  assertOwnerNotBanned,
  assertRenewable,
  assertUnarchivable,
  renewListingPatch,
  unarchiveListingPatch,
} from "@modules/listing/listing-lifecycle";
import { listingTypeFeedWhere } from "@modules/listing/listing-type.utils";
import { resolveCategorySubtreeIds } from "@modules/category/category-subtree.utils";
import { listingWindowDays, platformSettingsServiceInstance } from "@modules/platform-settings";
import { fetchSellerBusinessByUserId } from "@modules/business/seller-badge.utils";

const EXPIRED_LISTING_MESSAGE = "مدت نمایش این آگهی به پایان رسیده و قابل ویرایش یا ارتقا نیست.";

export class ClassifiedListingService {
  constructor(
    private readonly db: DBService,
    private readonly location: LocationService,
  ) {}

  async listFeed(query: ClassifiedFeedQuerySchemaType) {
    const { page, limit, sort, search, categoryId, provinceId, cityId, listingType, publishedWithin, promotion, ids, userId } =
      query;
    const offset = page * limit;
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const categoryIds = categoryId
      ? await resolveCategorySubtreeIds(this.db.instance, "CLASSIFIED", categoryId)
      : undefined;

    const where = mergeWhere(
      publishableFeedWhere(classifiedListings),
      ids ? inArray(classifiedListings.id, ids) : undefined,
      userId ? eq(classifiedListings.userId, userId) : undefined,
      listingWordSearchWhere(classifiedListings.title, search),
      listingCategoryWhere(classifiedListings.categoryId, categoryIds),
      provinceId ? eq(classifiedListings.provinceId, provinceId) : undefined,
      cityId ? eq(classifiedListings.cityId, cityId) : undefined,
      listingType ? listingTypeFeedWhere(classifiedListings.listingType, listingType) : undefined,
      publishedWithinWhere(classifiedListings.publishedAt, publishedWithin),
      promotion === "quick_sale"
        ? quickSaleWhere(classifiedListings)
        : ids
          ? undefined
          : excludeActiveSpecialSaleWhere(classifiedListings, now),
    );

    const orderBy =
      sort === "oldest"
        ? [
            promotionPinOrder(classifiedListings),
            listingRecencyOrder(classifiedListings.lastBumpedAt, classifiedListings.publishedAt, "asc"),
            asc(classifiedListings.id),
          ]
        : [
            promotionPinOrder(classifiedListings),
            listingRecencyOrder(classifiedListings.lastBumpedAt, classifiedListings.publishedAt, "desc"),
            desc(classifiedListings.id),
          ];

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

    const packed = await this.packList(rows);
    return {
      data: packed.map((row, index) => ({
        ...row,
        ...listingVisibilityMeta(
          row.publishedAt,
          listingWindowDays(expiry, "classified"),
          new Date(),
          rows[index]?.expiresAt,
        ),
      })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listRecentForLanding(limit = 8) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(classifiedListings),
      listingVisibilityWhere(
        classifiedListings.publishedAt,
        listingWindowDays(expiry, "classified"),
        new Date(),
        classifiedListings.expiresAt,
      ),
      excludeActivePromotionWhere(classifiedListings, now),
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
      .orderBy(
        listingRecencyOrder(classifiedListings.lastBumpedAt, classifiedListings.publishedAt, "desc"),
        desc(classifiedListings.id),
      )
      .limit(limit);

    return this.packLandingList(rows);
  }

  async listMapMarkers(limit = 80) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const clamped = Math.min(Math.max(limit, 1), 500);

    const where = mergeWhere(
      publishableFeedWhere(classifiedListings),
      listingVisibilityWhere(
        classifiedListings.publishedAt,
        listingWindowDays(expiry, "classified"),
        new Date(),
        classifiedListings.expiresAt,
      ),
      isNotNull(classifiedListings.latitude),
      isNotNull(classifiedListings.longitude),
    );

    const rows = await this.db.instance
      .select({
        ...CLASSIFIED_LIST_SELECT,
        latitude: classifiedListings.latitude,
        longitude: classifiedListings.longitude,
        address: classifiedListings.address,
        district: classifiedListings.district,
      })
      .from(classifiedListings)
      .where(where)
      .orderBy(
        promotionPinOrder(classifiedListings),
        listingRecencyOrder(classifiedListings.lastBumpedAt, classifiedListings.publishedAt, "desc"),
        desc(classifiedListings.id),
      )
      .limit(clamped);

    const packed = await this.packList(rows);

    return packed
      .map((row, index) => {
        const source = rows[index];
        const latitude = Number(source?.latitude);
        const longitude = Number(source?.longitude);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

        return {
          id: row.id,
          kind: "ad" as const,
          title: row.title,
          price: row.price,
          coverImage: row.coverImage,
          cityName: row.cityName,
          provinceName: row.provinceName,
          locationLabel: row.locationLabel,
          address: source?.address ?? null,
          district: source?.district ?? null,
          latitude,
          longitude,
          href: `/ads/${row.id}`,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item != null);
  }

  async listSpecialSalesForLanding(limit = 12) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(classifiedListings),
      listingVisibilityWhere(
        classifiedListings.publishedAt,
        listingWindowDays(expiry, "classified"),
        new Date(),
        classifiedListings.expiresAt,
      ),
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
      listingVisibilityWhere(
        classifiedListings.publishedAt,
        listingWindowDays(expiry, "classified"),
        new Date(),
        classifiedListings.expiresAt,
      ),
    );

    const [{ total }] = await this.db.instance.select({ total: count() }).from(classifiedListings).where(where);
    return total;
  }

  async getPublic(id: number) {
    const row = await this.findApprovedRow(id);
    void this.incrementViewCount(id);
    const [packed, expiry] = await Promise.all([
      this.packDetail(row),
      platformSettingsServiceInstance.get("listing_expiry"),
    ]);
    return {
      ...packed,
      ...listingVisibilityMeta(row.publishedAt, listingWindowDays(expiry, "classified"), new Date(), row.expiresAt),
    };
  }

  async listSimilarPublic(id: number, limit = 8) {
    const source = await this.findApprovedRow(id);
    const seen = new Set<number>([id]);
    const collected: Awaited<ReturnType<typeof this.fetchSimilarClassifiedRows>> = [];

    const pushRows = (rows: Awaited<ReturnType<typeof this.fetchSimilarClassifiedRows>>) => {
      for (const row of rows) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        collected.push(row);
        if (collected.length >= limit) break;
      }
    };

    // Prefer same category; fill remaining slots with random listings.
    if (source.categoryId != null) {
      pushRows(
        await this.fetchSimilarClassifiedRows(source.id, limit, {
          categoryId: source.categoryId,
        }),
      );
    }

    if (collected.length < limit) {
      pushRows(await this.fetchSimilarClassifiedRows(source.id, limit - collected.length + 3, {}, { random: true }));
    }

    return this.packList(collected.slice(0, limit));
  }

  async listPublicReviews(listingId: number) {
    await this.findApprovedRow(listingId);

    const rows = await this.db.instance
      .select({
        id: listingReviews.id,
        score: listingReviews.score,
        body: listingReviews.body,
        replyToId: listingReviews.replyToId,
        createdAt: listingReviews.createdAt,
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
      })
      .from(listingReviews)
      .innerJoin(users, eq(users.id, listingReviews.userId))
      .where(
        and(
          eq(listingReviews.entityType, "CLASSIFIED"),
          eq(listingReviews.entityId, listingId),
          eq(listingReviews.approvalStatus, "APPROVED"),
          isNull(listingReviews.deletedAt),
          isNull(users.deletedAt),
        ),
      )
      .orderBy(desc(listingReviews.createdAt));

    const reviews = rows.map((row) => ({
      id: row.id,
      score: row.score,
      body: row.body,
      replyToId: row.replyToId,
      createdAt: row.createdAt,
      user: {
        id: row.userId,
        firstName: null,
        lastName: null,
        phone: publicReviewPhoneTail(row.phone),
      },
    }));

    const scored = reviews.filter((r) => r.score != null && r.score > 0);
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<number, number>;
    for (const review of scored) {
      const star = review.score as number;
      if (star >= 1 && star <= 5) distribution[star] += 1;
    }

    const averageScore =
      scored.length > 0 ? Math.round((scored.reduce((sum, r) => sum + (r.score ?? 0), 0) / scored.length) * 10) / 10 : null;

    return {
      reviews,
      summary: {
        total: reviews.filter((r) => r.replyToId == null).length,
        averageScore,
        distribution,
      },
    };
  }

  async createPublicReview(userId: number, listingId: number, data: CreateClassifiedReviewSchemaType) {
    await this.findApprovedRow(listingId);

    if (data.replyToId) {
      const [parent] = await this.db.instance
        .select({ id: listingReviews.id })
        .from(listingReviews)
        .where(
          and(
            eq(listingReviews.id, data.replyToId),
            eq(listingReviews.entityType, "CLASSIFIED"),
            eq(listingReviews.entityId, listingId),
            eq(listingReviews.approvalStatus, "APPROVED"),
            isNull(listingReviews.deletedAt),
          ),
        )
        .limit(1);
      if (!parent) throw new AppError("نظر والد یافت نشد.", 404);
    }

    const reviewBody = data.body?.trim() || (data.score ? "امتیاز بدون توضیحات" : "");

    const [inserted] = await this.db.instance
      .insert(listingReviews)
      .values({
        entityType: "CLASSIFIED",
        entityId: listingId,
        userId,
        score: data.score ?? null,
        body: reviewBody,
        replyToId: data.replyToId ?? null,
        approvalStatus: "PENDING",
      })
      .$returningId();

    const [row] = await this.db.instance
      .select({
        id: listingReviews.id,
        score: listingReviews.score,
        body: listingReviews.body,
        replyToId: listingReviews.replyToId,
        approvalStatus: listingReviews.approvalStatus,
        createdAt: listingReviews.createdAt,
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
      })
      .from(listingReviews)
      .innerJoin(users, eq(users.id, listingReviews.userId))
      .where(eq(listingReviews.id, inserted.id))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);

    return {
      id: row.id,
      score: row.score,
      body: row.body,
      replyToId: row.replyToId,
      approvalStatus: row.approvalStatus,
      createdAt: row.createdAt,
      user: {
        id: row.userId,
        firstName: null,
        lastName: null,
        phone: publicReviewPhoneTail(row.phone),
      },
    };
  }

  private async incrementViewCount(id: number) {
    await this.db.instance
      .update(classifiedListings)
      .set({ viewCount: sql`${classifiedListings.viewCount} + 1` })
      .where(eq(classifiedListings.id, id));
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

    const [rows, [{ total }], expiry] = await Promise.all([
      this.db.instance
        .select(CLASSIFIED_DETAIL_SELECT)
        .from(classifiedListings)
        .where(where)
        .orderBy(desc(classifiedListings.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(classifiedListings).where(where),
      platformSettingsServiceInstance.get("listing_expiry"),
    ]);

    const packed = await this.packList(rows);
    return {
      data: packed.map((row, index) => ({
        ...row,
        ...listingVisibilityMeta(
          row.publishedAt,
          listingWindowDays(expiry, "classified"),
          new Date(),
          rows[index]?.expiresAt,
        ),
      })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getMine(userId: number, id: number) {
    const row = await this.findOwnedRow(id, userId);
    const [packed, expiry] = await Promise.all([
      this.packDetail(row),
      platformSettingsServiceInstance.get("listing_expiry"),
    ]);
    return {
      ...packed,
      ...listingVisibilityMeta(row.publishedAt, listingWindowDays(expiry, "classified"), new Date(), row.expiresAt),
    };
  }

  async create(userId: number, data: CreateClassifiedListingSchemaType, mediaPaths: string[], videoUploaderUserId?: number) {
    this.assertMediaCount(mediaPaths);
    await assertUserIdNotBlocked(this.db.instance, userId);

    return this.db.instance.transaction(async (tx) => {
      await this.assertCategory(tx, data.categoryId);
      const city = await this.location.resolveCityInProvince(tx, data.cityId, data.provinceId);
      if (!city) throw new AppError("شهر انتخاب‌شده با استان هم‌خوانی ندارد.", 400);

      const orderCode = await allocateListingOrderCode(tx, "CLASSIFIED");

      const [inserted] = await tx
        .insert(classifiedListings)
        .values({
          userId,
          orderCode,
          title: data.title,
          description: data.description,
          listingType: data.listingType,
          price: data.isNegotiable ? null : data.price != null ? toDecimalString(data.price) : null,
          isFixedPrice: data.isFixedPrice,
          isNegotiable: data.isNegotiable,
          isExchangeable: data.isExchangeable,
          discount: data.isNegotiable ? null : data.discount != null ? toDecimalString(data.discount) : null,
          provinceId: city.provinceId,
          cityId: city.cityId,
          categoryId: data.categoryId,
          latitude: data.latitude != null ? toDecimalString(data.latitude) : null,
          longitude: data.longitude != null ? toDecimalString(data.longitude) : null,
          address: data.address,
          district: data.district,
          contactPhone: data.contactPhone,
          status: "INACTIVE",
          approvalStatus: "PENDING",
          publishedAt: null,
        })
        .$returningId();

      assertFound(inserted, ErrorDefinitions.Http.Internal);
      await replaceClassifiedMedia(tx, inserted.id, mediaPaths);
      await videoServiceInstance.linkToEntity(tx, videoUploaderUserId ?? userId, data.videoPublicId, "CLASSIFIED", inserted.id);

      const row = await this.findRowById(tx, inserted.id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async update(userId: number, id: number, data: UpdateClassifiedListingSchemaType, mediaPaths?: string[]) {
    if (mediaPaths) this.assertMediaCount(mediaPaths);
    if (data.keptMediaIds !== undefined || mediaPaths !== undefined) {
      const keptCount = data.keptMediaIds?.length ?? 0;
      const newCount = mediaPaths?.length ?? 0;
      if (keptCount + newCount < 1 || keptCount + newCount > 10) {
        throw new AppError("تعداد تصاویر باید بین ۱ تا ۱۰ باشد.", 400);
      }
    }

    return this.db.instance.transaction(async (tx) => {
      const existing = await this.findOwnedRow(id, userId, tx);
      await this.assertNotVisibilityExpired(existing.publishedAt, existing.expiresAt);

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
        price: data.isNegotiable === true ? null : data.price != null ? toDecimalString(data.price) : undefined,
        isFixedPrice: data.isFixedPrice,
        isNegotiable: data.isNegotiable,
        isExchangeable: data.isExchangeable,
        discount: data.isNegotiable === true ? null : data.discount != null ? toDecimalString(data.discount) : undefined,
        categoryId: data.categoryId,
        latitude: data.latitude != null ? toDecimalString(data.latitude) : undefined,
        longitude: data.longitude != null ? toDecimalString(data.longitude) : undefined,
        address: data.address,
        district: data.district,
        contactPhone: data.contactPhone,
        provinceId,
        cityId,
        approvalStatus: "PENDING" as const,
        approvalRejectReason: null,
      });

      if (Object.keys(payload).length > 0) {
        await tx.update(classifiedListings).set(payload).where(eq(classifiedListings.id, id));
      }

      if (data.keptMediaIds !== undefined || mediaPaths !== undefined) {
        await mergeClassifiedMedia(tx, id, data.keptMediaIds ?? [], mediaPaths ?? []);
      } else if (mediaPaths) {
        await replaceClassifiedMedia(tx, id, mediaPaths);
      }
      await videoServiceInstance.linkToEntity(tx, userId, data.videoPublicId, "CLASSIFIED", id);

      const row = await this.findRowById(tx, id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async setVisibility(userId: number, id: number, status: "ACTIVE" | "INACTIVE") {
    const existing = await this.findOwnedRow(id, userId);
    await this.assertNotVisibilityExpired(existing.publishedAt, existing.expiresAt);
    await this.db.instance
      .update(classifiedListings)
      .set({ status, updatedAt: new Date() })
      .where(and(eq(classifiedListings.id, id), eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)));
    return this.getMine(userId, id);
  }

  async remove(userId: number, id: number) {
    await this.db.instance
      .update(classifiedListings)
      .set({ deletedAt: new Date(), status: "INACTIVE" })
      .where(and(eq(classifiedListings.id, id), eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)));

    void videoServiceInstance.deleteByEntity("CLASSIFIED", id);
    return { id, deleted: true };
  }

  async renew(userId: number, id: number) {
    const existing = await this.findOwnedRow(id, userId);
    await assertOwnerNotBanned(this.db.instance, userId);
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const windowDays = listingWindowDays(expiry, "classified");
    assertRenewable(existing, windowDays, "آگهی");
    const now = new Date();
    await this.db.instance
      .update(classifiedListings)
      .set(renewListingPatch(existing, now, windowDays))
      .where(and(eq(classifiedListings.id, id), eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)));
    return this.getMine(userId, id);
  }

  async archive(userId: number, id: number) {
    const existing = await this.findOwnedRow(id, userId);
    assertArchivable(existing, "آگهی");
    const now = new Date();
    await this.db.instance
      .update(classifiedListings)
      .set(archiveListingPatch(now))
      .where(and(eq(classifiedListings.id, id), eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)));
    return this.getMine(userId, id);
  }

  async unarchive(userId: number, id: number) {
    const existing = await this.findOwnedRow(id, userId);
    assertUnarchivable(existing, "آگهی");
    const now = new Date();
    await this.db.instance
      .update(classifiedListings)
      .set(unarchiveListingPatch(now))
      .where(and(eq(classifiedListings.id, id), eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)));
    return this.getMine(userId, id);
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
    const [row] = await this.db.instance
      .select({
        ...CLASSIFIED_DETAIL_SELECT,
        sellerResponseStatus: users.responseStatus,
        ownerPhone: users.phone,
        ownerFirstName: users.firstName,
        ownerLastName: users.lastName,
        ownerAvatar: users.avatar,
        ownerIsVerified: users.isVerified,
      })
      .from(classifiedListings)
      .leftJoin(users, eq(classifiedListings.userId, users.id))
      .where(
        and(eq(classifiedListings.id, id), publishableFeedWhere(classifiedListings)),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findOwnedRow(id: number, userId: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx
      .select(CLASSIFIED_DETAIL_SELECT)
      .from(classifiedListings)
      .where(and(eq(classifiedListings.id, id), eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async assertNotVisibilityExpired(
    publishedAt: Date | string | null | undefined,
    explicitExpiresAt?: Date | string | null,
  ) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    if (isListingVisibilityExpired(publishedAt, listingWindowDays(expiry, "classified"), new Date(), explicitExpiresAt)) {
      throw new AppError(EXPIRED_LISTING_MESSAGE, 403);
    }
  }

  private async findRowById(tx: DbOrTx, id: number) {
    const [row] = await tx
      .select(CLASSIFIED_DETAIL_SELECT)
      .from(classifiedListings)
      .where(and(eq(classifiedListings.id, id), isNull(classifiedListings.deletedAt)))
      .limit(1);

    return row;
  }

  private async packLandingList<T extends { id: number; cityId: number | null; categoryId: number | null }>(rows: T[]) {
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

  private async fetchSimilarClassifiedRows(
    excludeId: number,
    limit: number,
    match: { categoryId?: number } = {},
    options: { random?: boolean } = {},
  ) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(classifiedListings),
      listingVisibilityWhere(
        classifiedListings.publishedAt,
        listingWindowDays(expiry, "classified"),
        new Date(),
        classifiedListings.expiresAt,
      ),
      excludeActiveSpecialSaleWhere(classifiedListings, now),
      ne(classifiedListings.id, excludeId),
      match.categoryId != null ? eq(classifiedListings.categoryId, match.categoryId) : undefined,
    );

    const query = this.db.instance.select(CLASSIFIED_LIST_SELECT).from(classifiedListings).where(where).limit(limit);

    if (options.random) {
      return query.orderBy(sql`RAND()`);
    }

    return query.orderBy(
      promotionPinOrder(classifiedListings),
      listingRecencyOrder(classifiedListings.lastBumpedAt, classifiedListings.publishedAt, "desc"),
      desc(classifiedListings.id),
    );
  }

  private async packList<T extends { id: number; cityId: number | null; categoryId?: number | null; userId?: number | null }>(
    rows: T[],
  ) {
    const categoryIds = [...new Set(rows.map((row) => row.categoryId).filter((id): id is number => id != null))];
    const listingIds = rows.map((row) => row.id);
    const [covers, labels, hasVideoSet, imageCountMap, categoryRows] = await Promise.all([
      fetchClassifiedCoverMap(this.db.instance, listingIds),
      this.location.getLabelsByCityIds(
        this.db.instance,
        rows.map((r) => r.cityId).filter((id): id is number => id != null),
      ),
      fetchClassifiedHasVideoSet(this.db.instance, listingIds),
      fetchClassifiedImageCountMap(this.db.instance, listingIds),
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
      const sellerBadges: Array<{ slug: string; label: string }> = [];
      return enrichListingPromotion({
        ...row,
        coverImage: cover?.filePath ?? null,
        cityName: location?.cityName ?? null,
        provinceName: location?.provinceName ?? null,
        locationLabel: location?.label ?? null,
        hasVideo: hasVideoSet.has(row.id),
        imageCount: imageCountMap.get(row.id) ?? 0,
        categoryName: row.categoryId != null ? (categoryNameById.get(row.categoryId) ?? null) : null,
        sellerBadges,
      });
    });
  }

  private async packDetail(row: Awaited<ReturnType<typeof this.findRowById>> & object) {
    const ownerUserId =
      (row as { userId?: number | null }).userId != null &&
      Number.isInteger((row as { userId?: number | null }).userId)
        ? Number((row as { userId: number }).userId)
        : null;

    const [media, labels, video] = await Promise.all([
      fetchClassifiedMediaList(this.db.instance, row.id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
      videoServiceInstance.getForEntity("CLASSIFIED", row.id),
    ]);

    const location = row.cityId != null ? labels.get(row.cityId) : undefined;
    const ownerRow = row as typeof row & {
      userId?: number | null;
      ownerFirstName?: string | null;
      ownerLastName?: string | null;
      ownerAvatar?: string | null;
      ownerIsVerified?: boolean | null;
      ownerPhone?: string | null;
      sellerResponseStatus?: string | null;
    };

    const {
      ownerFirstName,
      ownerLastName,
      ownerAvatar,
      ownerIsVerified,
      ownerPhone,
      sellerResponseStatus,
      ...rest
    } = ownerRow;
    const sellerBusiness = await fetchSellerBusinessByUserId(this.db.instance, ownerRow.userId);
    const sellerBadges = sellerBusiness?.badges ?? [];
    const ownerContactPhone = resolveListingContactPhone(
      rest.contactPhone,
      ownerPhone,
    );

    return {
      ...rest,
      contactPhone: ownerContactPhone,
      sellerResponseStatus: sellerResponseStatus ?? null,
      media,
      video,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      locationLabel: location?.label ?? null,
      sellerBadges,
      sellerBusiness,
      owner:
        ownerRow.userId != null
          ? {
              id: ownerRow.userId,
              firstName: ownerFirstName ?? null,
              lastName: ownerLastName ?? null,
              avatar: ownerAvatar ?? null,
              isVerified: Boolean(ownerIsVerified),
              responseStatus: sellerResponseStatus ?? null,
              phone: ownerContactPhone,
              sellerBadges,
            }
          : null,
    };
  }
}

export const classifiedListingServiceInstance = new ClassifiedListingService(dbServiceInstance, locationServiceInstance);
