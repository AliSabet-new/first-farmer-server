import { and, asc, count, desc, eq, exists, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";

import { categories, cities, listingReviews, ownerProductRegistrationMedia, ownerProductRegistrations, users } from "@/config";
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
import type { PromotionListingRow } from "@modules/listing-promotion/listing-promotion.utils";

import { OWNER_PRODUCT_DETAIL_SELECT, OWNER_PRODUCT_LIST_SELECT } from "@modules/owner-product/owner-product.constants";
import type {
  CreateOwnerProductSchemaType,
  OwnerProductFeedQuerySchemaType,
  OwnerProductMineQuerySchemaType,
  UpdateOwnerProductSchemaType,
} from "@modules/owner-product/owner-product.dto";
import { shouldClearHarvestedAtForProcessStatus } from "@modules/owner-product/owner-product.dto";
import { harvestWindowDaysForStorage } from "@modules/owner-product/owner-product-harvest-window.utils";
import { preSaleDaysForStorage } from "@modules/owner-product/owner-product-pre-sale.utils";
import {
  isOwnerProductEligibleForMap,
  resolveEffectiveOwnerProductProcessStatus,
} from "@modules/owner-product/owner-product-process-status.utils";
import type { CreateOwnerProductReviewSchemaType } from "@modules/owner-product/owner-product-review.dto";
import {
  fetchOwnerProductCoverMap,
  fetchOwnerProductHasVideoSet,
  fetchOwnerProductImageCountMap,
  fetchOwnerProductMediaList,
  mergeOwnerProductMedia,
  replaceOwnerProductMedia,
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
import { resolveCategorySubtreeIds } from "@modules/category/category-subtree.utils";
import { listingWindowDays, platformSettingsServiceInstance } from "@modules/platform-settings";
import { fetchSellerBusinessByUserId } from "@modules/business/seller-badge.utils";

const EXPIRED_PRODUCT_MESSAGE = "مدت نمایش این محصول به پایان رسیده و قابل ویرایش یا ارتقا نیست.";
export class OwnerProductService {
  constructor(
    private readonly db: DBService,
    private readonly location: LocationService,
  ) {}

  async listFeed(query: OwnerProductFeedQuerySchemaType) {
    const {
      page,
      limit,
      sort,
      search,
      categoryId,
      provinceId,
      cityId,
      publishedWithin,
      promotion,
      ids,
      hasLocation,
      userId,
      ownerUserId,
    } = query;
    const offset = page * limit;
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();
    const ownerFilterId = userId ?? ownerUserId;

    const categoryIds = categoryId ? await resolveCategorySubtreeIds(this.db.instance, "OWNER_PRODUCT", categoryId) : undefined;

    const ownerFilter = ownerFilterId != null ? eq(ownerProductRegistrations.userId, ownerFilterId) : undefined;

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      ids ? inArray(ownerProductRegistrations.id, ids) : undefined,
      ownerFilter,
      listingWordSearchWhere(ownerProductRegistrations.title, search),
      listingCategoryWhere(ownerProductRegistrations.categoryId, categoryIds),
      cityId ? eq(ownerProductRegistrations.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      publishedWithinWhere(ownerProductRegistrations.publishedAt, publishedWithin),
      hasLocation
        ? and(isNotNull(ownerProductRegistrations.latitude), isNotNull(ownerProductRegistrations.longitude))
        : undefined,
      promotion === "quick_sale"
        ? quickSaleWhere(ownerProductRegistrations)
        : ids || hasLocation
          ? undefined
          : excludeActiveSpecialSaleWhere(ownerProductRegistrations, now),
    );

    const orderBy =
      sort === "oldest"
        ? [
            promotionPinOrder(ownerProductRegistrations),
            listingRecencyOrder(ownerProductRegistrations.lastBumpedAt, ownerProductRegistrations.publishedAt, "asc"),
            asc(ownerProductRegistrations.id),
          ]
        : [
            promotionPinOrder(ownerProductRegistrations),
            listingRecencyOrder(ownerProductRegistrations.lastBumpedAt, ownerProductRegistrations.publishedAt, "desc"),
            desc(ownerProductRegistrations.id),
          ];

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

    const packed = await this.packList(rows);
    return {
      data: packed.map((row) => ({
        ...row,
        ...listingVisibilityMeta(row.publishedAt, listingWindowDays(expiry, "ownerProduct"), new Date(), row.expiresAt),
      })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listRecentForLanding(limit = 8) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(
        ownerProductRegistrations.publishedAt,
        listingWindowDays(expiry, "ownerProduct"),
        new Date(),
        ownerProductRegistrations.expiresAt,
      ),
      excludeActivePromotionWhere(ownerProductRegistrations, now),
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
      .orderBy(
        listingRecencyOrder(ownerProductRegistrations.lastBumpedAt, ownerProductRegistrations.publishedAt, "desc"),
        desc(ownerProductRegistrations.id),
      )
      .limit(limit);

    return this.packLandingList(rows);
  }

  async listMapMarkers(limit = 80) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const clamped = Math.min(Math.max(limit, 1), 500);
    // Over-fetch: some DB statuses expire into «استعلام موجودی» and must be dropped.
    const fetchLimit = Math.min(500, Math.max(clamped * 3, clamped));

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(
        ownerProductRegistrations.publishedAt,
        listingWindowDays(expiry, "ownerProduct"),
        new Date(),
        ownerProductRegistrations.expiresAt,
      ),
      isNotNull(ownerProductRegistrations.latitude),
      isNotNull(ownerProductRegistrations.longitude),
      // Candidates for map; final eligibility uses client-synced expiry/effective status.
      or(
        inArray(ownerProductRegistrations.processStatus, ["BEFORE_HARVEST", "HARVESTING", "READY_TO_HARVEST"]),
        and(isNull(ownerProductRegistrations.processStatus), isNotNull(ownerProductRegistrations.harvestedAt)),
      ),
    );

    const rows = await this.db.instance
      .select({
        ...OWNER_PRODUCT_LIST_SELECT,
        latitude: ownerProductRegistrations.latitude,
        longitude: ownerProductRegistrations.longitude,
        address: ownerProductRegistrations.address,
        district: ownerProductRegistrations.district,
      })
      .from(ownerProductRegistrations)
      .where(where)
      .orderBy(
        promotionPinOrder(ownerProductRegistrations),
        listingRecencyOrder(ownerProductRegistrations.lastBumpedAt, ownerProductRegistrations.publishedAt, "desc"),
        desc(ownerProductRegistrations.id),
      )
      .limit(fetchLimit);

    const packed = await this.packList(rows);

    return packed
      .map((row, index) => {
        const source = rows[index];
        const latitude = Number(source?.latitude);
        const longitude = Number(source?.longitude);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

        const listingDates = {
          processStatus: source?.processStatus ?? row.processStatus ?? null,
          harvestedAt: source?.harvestedAt ?? row.harvestedAt ?? null,
          publishedAt: row.publishedAt ?? source?.publishedAt ?? null,
          createdAt: row.createdAt ?? source?.createdAt ?? null,
          preSaleDays: source?.preSaleDays ?? row.preSaleDays ?? null,
          harvestWindowDays: source?.harvestWindowDays ?? row.harvestWindowDays ?? null,
        };

        if (!isOwnerProductEligibleForMap(listingDates)) return null;

        const effectiveStatus = resolveEffectiveOwnerProductProcessStatus(listingDates);

        return {
          id: row.id,
          kind: "product" as const,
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
          weight: source?.weight ?? row.weight ?? null,
          weightUnit: source?.weightUnit ?? row.weightUnit ?? null,
          processStatus: effectiveStatus,
          harvestedAt: listingDates.harvestedAt,
          preSaleDays: listingDates.preSaleDays,
          harvestWindowDays: listingDates.harvestWindowDays,
          isNegotiable: Boolean(source?.isNegotiable ?? row.isNegotiable),
          publishedAt: listingDates.publishedAt,
          createdAt: listingDates.createdAt,
          href: `/products/${row.id}`,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item != null)
      .slice(0, clamped);
  }

  async listSpecialSalesForLanding(limit = 12) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(
        ownerProductRegistrations.publishedAt,
        listingWindowDays(expiry, "ownerProduct"),
        new Date(),
        ownerProductRegistrations.expiresAt,
      ),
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
      listingVisibilityWhere(
        ownerProductRegistrations.publishedAt,
        listingWindowDays(expiry, "ownerProduct"),
        new Date(),
        ownerProductRegistrations.expiresAt,
      ),
    );

    const [{ total }] = await this.db.instance.select({ total: count() }).from(ownerProductRegistrations).where(where);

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
      ...listingVisibilityMeta(row.publishedAt, listingWindowDays(expiry, "ownerProduct"), new Date(), row.expiresAt),
    };
  }

  async listSimilarPublic(id: number, limit = 8) {
    const source = await this.findApprovedRow(id);
    const seen = new Set<number>([id]);
    const collected: Awaited<ReturnType<typeof this.fetchSimilarOwnerProductRows>> = [];

    const pushRows = (rows: Awaited<ReturnType<typeof this.fetchSimilarOwnerProductRows>>) => {
      for (const row of rows) {
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        collected.push(row);
        if (collected.length >= limit) break;
      }
    };

    // Prefer same category; fill remaining slots with random products.
    if (source.categoryId != null) {
      pushRows(
        await this.fetchSimilarOwnerProductRows(source.id, limit, {
          categoryId: source.categoryId,
        }),
      );
    }

    if (collected.length < limit) {
      pushRows(await this.fetchSimilarOwnerProductRows(source.id, limit - collected.length + 3, {}, { random: true }));
    }

    return this.packList(collected.slice(0, limit));
  }

  async listPublicReviews(productId: number) {
    await this.findApprovedRow(productId);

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
          eq(listingReviews.entityType, "OWNER_PRODUCT"),
          eq(listingReviews.entityId, productId),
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

  async createPublicReview(userId: number, productId: number, data: CreateOwnerProductReviewSchemaType) {
    await this.findApprovedRow(productId);

    if (data.replyToId) {
      const [parent] = await this.db.instance
        .select({ id: listingReviews.id })
        .from(listingReviews)
        .where(
          and(
            eq(listingReviews.id, data.replyToId),
            eq(listingReviews.entityType, "OWNER_PRODUCT"),
            eq(listingReviews.entityId, productId),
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
        entityType: "OWNER_PRODUCT",
        entityId: productId,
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
      .update(ownerProductRegistrations)
      .set({ viewCount: sql`${ownerProductRegistrations.viewCount} + 1` })
      .where(eq(ownerProductRegistrations.id, id));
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

    const [rows, [{ total }], expiry] = await Promise.all([
      this.db.instance
        .select(OWNER_PRODUCT_DETAIL_SELECT)
        .from(ownerProductRegistrations)
        .where(where)
        .orderBy(desc(ownerProductRegistrations.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(ownerProductRegistrations).where(where),
      platformSettingsServiceInstance.get("listing_expiry"),
    ]);

    const packed = await this.packList(rows);
    return {
      data: packed.map((row) => ({
        ...row,
        ...listingVisibilityMeta(row.publishedAt, listingWindowDays(expiry, "ownerProduct"), new Date(), row.expiresAt),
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
      ...listingVisibilityMeta(row.publishedAt, listingWindowDays(expiry, "ownerProduct"), new Date(), row.expiresAt),
    };
  }

  async create(userId: number, data: CreateOwnerProductSchemaType, mediaPaths: string[], videoUploaderUserId?: number) {
    this.assertMediaCount(mediaPaths);
    await assertUserIdNotBlocked(this.db.instance, userId);

    return this.db.instance.transaction(async (tx) => {
      await this.assertCategory(tx, data.categoryId);
      const city = await this.location.resolveCity(tx, data.cityId);
      if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);

      const orderCode = await allocateListingOrderCode(tx, "OWNER_PRODUCT");

      const [inserted] = await tx
        .insert(ownerProductRegistrations)
        .values({
          userId,
          orderCode,
          title: data.title,
          description: data.description,
          phone: data.phone,
          categoryId: data.categoryId,
          cityId: city.cityId,
          price: data.isNegotiable ? "0" : (toDecimalString(data.price) ?? "0"),
          weight: data.weight != null ? toDecimalString(data.weight, 3) : null,
          weightUnit: data.weightUnit ?? "KG",
          isFixedPrice: data.isFixedPrice,
          isNegotiable: data.isNegotiable,
          isExchangeable: data.isExchangeable,
          discount: data.isNegotiable ? null : data.discount != null ? toDecimalString(data.discount) : null,
          latitude: data.latitude != null ? toDecimalString(data.latitude) : null,
          longitude: data.longitude != null ? toDecimalString(data.longitude) : null,
          address: data.address,
          district: data.district,
          plantedAt: data.plantedAt,
          harvestedAt: shouldClearHarvestedAtForProcessStatus(data.processStatus) ? null : data.harvestedAt,
          processStatus: data.processStatus ?? null,
          preSaleDays: preSaleDaysForStorage(data.processStatus, data.preSaleDays),
          harvestWindowDays: harvestWindowDaysForStorage(data.processStatus, data.harvestWindowDays),
          status: "INACTIVE",
          approvalStatus: "PENDING",
          publishedAt: null,
        })
        .$returningId();

      assertFound(inserted, ErrorDefinitions.Http.Internal);
      await replaceOwnerProductMedia(tx, inserted.id, mediaPaths);
      await videoServiceInstance.linkToEntity(
        tx,
        videoUploaderUserId ?? userId,
        data.videoPublicId,
        "OWNER_PRODUCT",
        inserted.id,
      );

      const row = await this.findRowById(tx, inserted.id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async update(userId: number, id: number, data: UpdateOwnerProductSchemaType, mediaPaths?: string[]) {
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
        price: data.isNegotiable === true ? "0" : data.price !== undefined ? (toDecimalString(data.price) ?? "0") : undefined,
        weight: data.weight !== undefined ? toDecimalString(data.weight, 3) : undefined,
        weightUnit: data.weightUnit ?? undefined,
        isFixedPrice: data.isFixedPrice,
        isNegotiable: data.isNegotiable,
        isExchangeable: data.isExchangeable,
        discount: data.isNegotiable === true ? null : data.discount !== undefined ? toDecimalString(data.discount) : undefined,
        latitude: data.latitude !== undefined ? toDecimalString(data.latitude) : undefined,
        longitude: data.longitude !== undefined ? toDecimalString(data.longitude) : undefined,
        address: data.address,
        district: data.district,
        plantedAt: data.plantedAt,
        harvestedAt:
          data.processStatus === "READY_TO_HARVEST" || data.processStatus === "HARVESTED"
            ? null
            : data.harvestedAt,
        processStatus: data.processStatus,
        preSaleDays:
          data.processStatus !== undefined || data.preSaleDays !== undefined
            ? preSaleDaysForStorage(data.processStatus ?? existing.processStatus, data.preSaleDays ?? existing.preSaleDays)
            : undefined,
        harvestWindowDays:
          data.processStatus !== undefined || data.harvestWindowDays !== undefined
            ? harvestWindowDaysForStorage(
                data.processStatus ?? existing.processStatus,
                data.harvestWindowDays !== undefined ? data.harvestWindowDays : existing.harvestWindowDays,
              )
            : undefined,
        approvalStatus: "PENDING" as const,
        approvalRejectReason: null,
      });

      if (Object.keys(payload).length > 0) {
        await tx.update(ownerProductRegistrations).set(payload).where(eq(ownerProductRegistrations.id, id));
      }

      if (data.keptMediaIds !== undefined || mediaPaths !== undefined) {
        await mergeOwnerProductMedia(tx, id, data.keptMediaIds ?? [], mediaPaths ?? []);
      } else if (mediaPaths) {
        await replaceOwnerProductMedia(tx, id, mediaPaths);
      }
      await videoServiceInstance.linkToEntity(tx, userId, data.videoPublicId, "OWNER_PRODUCT", id);

      const row = await this.findRowById(tx, id);
      assertFound(row);
      return this.packDetail(row);
    });
  }

  async setVisibility(userId: number, id: number, status: "ACTIVE" | "INACTIVE") {
    const existing = await this.findOwnedRow(id, userId);
    await this.assertNotVisibilityExpired(existing.publishedAt, existing.expiresAt);
    await this.db.instance
      .update(ownerProductRegistrations)
      .set({ status, updatedAt: new Date() })
      .where(
        and(
          eq(ownerProductRegistrations.id, id),
          eq(ownerProductRegistrations.userId, userId),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      );
    return this.getMine(userId, id);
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

    void videoServiceInstance.deleteByEntity("OWNER_PRODUCT", id);
    return { id, deleted: true };
  }

  async renew(userId: number, id: number) {
    const existing = await this.findOwnedRow(id, userId);
    await assertOwnerNotBanned(this.db.instance, userId);
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const windowDays = listingWindowDays(expiry, "ownerProduct");
    assertRenewable(existing, windowDays, "محصول");
    const now = new Date();
    await this.db.instance
      .update(ownerProductRegistrations)
      .set(renewListingPatch(existing, now, windowDays))
      .where(
        and(
          eq(ownerProductRegistrations.id, id),
          eq(ownerProductRegistrations.userId, userId),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      );
    return this.getMine(userId, id);
  }

  async archive(userId: number, id: number) {
    const existing = await this.findOwnedRow(id, userId);
    assertArchivable(existing, "محصول");
    const now = new Date();
    await this.db.instance
      .update(ownerProductRegistrations)
      .set(archiveListingPatch(now))
      .where(
        and(
          eq(ownerProductRegistrations.id, id),
          eq(ownerProductRegistrations.userId, userId),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      );
    return this.getMine(userId, id);
  }

  async unarchive(userId: number, id: number) {
    const existing = await this.findOwnedRow(id, userId);
    assertUnarchivable(existing, "محصول");
    const now = new Date();
    await this.db.instance
      .update(ownerProductRegistrations)
      .set(unarchiveListingPatch(now))
      .where(
        and(
          eq(ownerProductRegistrations.id, id),
          eq(ownerProductRegistrations.userId, userId),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      );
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
      .where(and(eq(categories.id, categoryId), eq(categories.domain, "OWNER_PRODUCT"), isNull(categories.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("دسته‌بندی انتخاب‌شده معتبر نیست.", 400);
  }

  private async findApprovedRow(id: number) {
    const [row] = await this.db.instance
      .select({
        ...OWNER_PRODUCT_DETAIL_SELECT,
        sellerResponseStatus: users.responseStatus,
        ownerPhone: users.phone,
        ownerFirstName: users.firstName,
        ownerLastName: users.lastName,
        ownerAvatar: users.avatar,
        ownerIsVerified: users.isVerified,
      })
      .from(ownerProductRegistrations)
      .leftJoin(users, eq(ownerProductRegistrations.userId, users.id))
      .where(
        and(eq(ownerProductRegistrations.id, id), publishableFeedWhere(ownerProductRegistrations)),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async findOwnedRow(id: number, userId: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx
      .select({
        ...OWNER_PRODUCT_DETAIL_SELECT,
        sellerResponseStatus: users.responseStatus,
        ownerPhone: users.phone,
        ownerFirstName: users.firstName,
        ownerLastName: users.lastName,
        ownerAvatar: users.avatar,
        ownerIsVerified: users.isVerified,
      })
      .from(ownerProductRegistrations)
      .leftJoin(users, eq(ownerProductRegistrations.userId, users.id))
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

  private async assertNotVisibilityExpired(
    publishedAt: Date | string | null | undefined,
    explicitExpiresAt?: Date | string | null,
  ) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    if (isListingVisibilityExpired(publishedAt, listingWindowDays(expiry, "ownerProduct"), new Date(), explicitExpiresAt)) {
      throw new AppError(EXPIRED_PRODUCT_MESSAGE, 403);
    }
  }

  private async findRowById(tx: DbOrTx, id: number) {
    const [row] = await tx
      .select({
        ...OWNER_PRODUCT_DETAIL_SELECT,
        sellerResponseStatus: users.responseStatus,
        ownerPhone: users.phone,
        ownerFirstName: users.firstName,
        ownerLastName: users.lastName,
        ownerAvatar: users.avatar,
        ownerIsVerified: users.isVerified,
      })
      .from(ownerProductRegistrations)
      .leftJoin(users, eq(ownerProductRegistrations.userId, users.id))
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

  private async fetchSimilarOwnerProductRows(
    excludeId: number,
    limit: number,
    match: { categoryId?: number } = {},
    options: { random?: boolean } = {},
  ) {
    const expiry = await platformSettingsServiceInstance.get("listing_expiry");
    const now = new Date();

    const where = mergeWhere(
      publishableFeedWhere(ownerProductRegistrations),
      listingVisibilityWhere(
        ownerProductRegistrations.publishedAt,
        listingWindowDays(expiry, "ownerProduct"),
        new Date(),
        ownerProductRegistrations.expiresAt,
      ),
      excludeActiveSpecialSaleWhere(ownerProductRegistrations, now),
      ne(ownerProductRegistrations.id, excludeId),
      match.categoryId != null ? eq(ownerProductRegistrations.categoryId, match.categoryId) : undefined,
    );

    const query = this.db.instance
      .select(OWNER_PRODUCT_LIST_SELECT)
      .from(ownerProductRegistrations)
      .leftJoin(cities, eq(ownerProductRegistrations.cityId, cities.id))
      .where(where)
      .limit(limit);

    if (options.random) {
      return query.orderBy(sql`RAND()`);
    }

    return query.orderBy(
      promotionPinOrder(ownerProductRegistrations),
      listingRecencyOrder(ownerProductRegistrations.lastBumpedAt, ownerProductRegistrations.publishedAt, "desc"),
      desc(ownerProductRegistrations.id),
    );
  }

  private async packList<
    T extends PromotionListingRow & {
      id: number;
      cityId: number | null;
      categoryId?: number | null;
      userId?: number | null;
    },
  >(rows: T[]) {
    const categoryIds = [...new Set(rows.map((row) => row.categoryId).filter((id): id is number => id != null))];
    const registrationIds = rows.map((row) => row.id);
    const [covers, labels, hasVideoSet, imageCountMap, categoryRows] = await Promise.all([
      fetchOwnerProductCoverMap(this.db.instance, registrationIds),
      this.location.getLabelsByCityIds(
        this.db.instance,
        rows.map((r) => r.cityId).filter((id): id is number => id != null),
      ),
      fetchOwnerProductHasVideoSet(this.db.instance, registrationIds),
      fetchOwnerProductImageCountMap(this.db.instance, registrationIds),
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

  private async packDetail(row: NonNullable<Awaited<ReturnType<typeof this.findRowById>>>) {
    const [media, labels, video] = await Promise.all([
      fetchOwnerProductMediaList(this.db.instance, row.id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
      videoServiceInstance.getForEntity("OWNER_PRODUCT", row.id),
    ]);

    const location = row.cityId != null ? labels.get(row.cityId) : undefined;
    const ownerRow = row as typeof row & {
      ownerFirstName?: string | null;
      ownerLastName?: string | null;
      ownerAvatar?: string | null;
      ownerIsVerified?: boolean | null;
      ownerPhone?: string | null;
      sellerResponseStatus?: string | null;
    };

    const { ownerFirstName, ownerLastName, ownerAvatar, ownerIsVerified, ownerPhone, sellerResponseStatus, ...rest } = ownerRow;
    const sellerBusiness = await fetchSellerBusinessByUserId(this.db.instance, rest.userId);
    const sellerBadges = sellerBusiness?.badges ?? [];
    const ownerContactPhone = resolveListingContactPhone(rest.phone, ownerPhone);

    return {
      ...rest,
      phone: ownerContactPhone,
      sellerResponseStatus: sellerResponseStatus ?? null,
      media,
      video,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      provinceId: location?.provinceId ?? null,
      locationLabel: location?.label ?? null,
      sellerBadges,
      sellerBusiness,
      owner:
        rest.userId != null
          ? {
              id: rest.userId,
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

export const ownerProductServiceInstance = new OwnerProductService(dbServiceInstance, locationServiceInstance);
