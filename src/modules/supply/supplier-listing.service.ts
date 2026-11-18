import { and, asc, count, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";

import {
  businessProfiles,
  cities,
  equipmentSupplierListingMedia,
  equipmentSupplierListings,
  inputsSupplierListingMedia,
  inputsSupplierListings,
  listingReviews,
  productSupplierListingMedia,
  productSupplierListings,
  users,
} from "@/config";
import { ErrorDefinitions, patchPayload, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import {
  escapeLikePattern,
  foldPersianForSearch,
  persianFoldedLikePattern,
  persianLike,
  sqlFoldPersianColumn,
} from "@/common/utils/persian-search.utils";
import { publicReviewPhoneTail } from "@/common/utils/phone";
import type { APPROVAL_STATUSES, BusinessKind, EquipmentActivityCategory, InputsActivityCategory } from "@/config/schema/enums";
import { AppError, DBService, dbServiceInstance } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  resolveApprovalRejectReasonPatch,
  resolveApprovalStatusPatch,
  resolvePublishedAtOnApprove,
} from "@modules/admin/listings/admin-listing-approval.utils";
import { businessServiceInstance } from "@modules/business/business.service";
import { TRUST_LEVEL } from "@modules/business/supplier-trust.constants";
import { locationServiceInstance } from "@modules/location";
import { publishableFeedWhere } from "@modules/listing/listing-feed.utils";
import { pickEquipmentListingSpecs, pickInputsListingSpecs } from "@modules/supply/listing-specs";
import {
  childBusinessProfileTable,
  supplierListingStack,
  supplierListingsTableName,
  supplyStack,
} from "@modules/supply/supply-kind.utils";
import type {
  CreateEquipmentListingSchemaType,
  CreateInputsListingSchemaType,
  CreateProductListingSchemaType,
  CreateSupplierListingSchemaType,
  SupplierListingMineQuerySchemaType,
  UpdateEquipmentListingSchemaType,
  UpdateInputsListingSchemaType,
  UpdateProductListingSchemaType,
  UpdateSupplierListingSchemaType,
} from "@modules/supply/supplier-listing.dto";
import type { CreateSupplierListingReviewSchemaType } from "@modules/supply/supplier-listing-review.dto";
import {
  activeBuyLinkIdSet,
  listingModesForBusinesses,
  ownerBuyLinkFields,
  planListingBuyLink,
  publicBuyUrl,
  saveListingBuyLink,
  softDeleteListingBuyLink,
} from "@modules/supply/listing-buy-link";
import { videoServiceInstance } from "@modules/video/video.service";

type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

type ListingTable = typeof productSupplierListings | typeof inputsSupplierListings | typeof equipmentSupplierListings;
type MediaTable = typeof productSupplierListingMedia | typeof inputsSupplierListingMedia | typeof equipmentSupplierListingMedia;
type PackedListingRow = Awaited<ReturnType<SupplierListingService["packList"]>>[number];

function stack(kind: BusinessKind): { listings: ListingTable; media: MediaTable } {
  return supplierListingStack(kind);
}

function videoEntityType(kind: BusinessKind) {
  return supplyStack(kind).videoEntityType;
}

function reviewEntityType(kind: BusinessKind) {
  return supplyStack(kind).reviewEntityType;
}

function toStoredPublicPath(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  let path = raw.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
  const publicIdx = path.indexOf("public/");
  if (publicIdx >= 0) path = path.slice(publicIdx);
  if (!path.startsWith("public/")) path = `public/${path}`;
  return path;
}

function toPublicUrl(raw?: string | null): string | null {
  const stored = toStoredPublicPath(raw);
  return stored ? `/${stored}` : null;
}

function toFsPath(raw?: string | null): string | null {
  const stored = toStoredPublicPath(raw);
  return stored ? `./${stored}` : null;
}

function commerceColumns(data: CreateSupplierListingSchemaType | UpdateSupplierListingSchemaType, partial = false) {
  const basePrice = data.basePrice !== undefined ? toDecimalString(data.basePrice) : undefined;
  // No base price ⇒ no discount. Explicit discount null clears it.
  const discount =
    basePrice === null
      ? null
      : data.discount !== undefined
        ? toDecimalString(data.discount)
        : undefined;

  return {
    title: data.title,
    description: data.description,
    categoryId: data.categoryId === undefined && partial ? undefined : (data.categoryId ?? null),
    unit: data.unit,
    basePrice,
    discount,
    priceUnit: data.priceUnit === undefined && partial ? undefined : (data.priceUnit ?? null),
    minOrderQty: data.minOrderQty !== undefined ? toDecimalString(data.minOrderQty) : undefined,
    minOrderUnit: data.minOrderUnit === undefined && partial ? undefined : (data.minOrderUnit ?? null),
    capacityNotes: data.capacityNotes,
    capacityAmount: data.capacityAmount !== undefined ? toDecimalString(data.capacityAmount) : undefined,
    capacityUnit: data.capacityUnit === undefined && partial ? undefined : (data.capacityUnit ?? null),
    capacityPeriod: data.capacityPeriod === undefined && partial ? undefined : (data.capacityPeriod ?? null),
    availabilityStatus: data.availabilityStatus === undefined && partial ? undefined : (data.availabilityStatus ?? "READY"),
  };
}

export class SupplierListingService {
  constructor(private readonly db: DBService) {}

  async listMine(userId: number, kind: BusinessKind, query: SupplierListingMineQuerySchemaType) {
    const parent = await this.requireOwnedBusiness(userId, kind);
    await businessServiceInstance.requireActiveChild(kind, parent.id);
    const { listings } = stack(kind);
    const { page, limit, status, approvalStatus } = query;
    const where = and(
      eq(listings.businessId, parent.id),
      isNull(listings.deletedAt),
      status ? eq(listings.status, status) : undefined,
      approvalStatus ? eq(listings.approvalStatus, approvalStatus) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(listings)
        .where(where)
        .orderBy(desc(listings.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(listings).where(where),
    ]);

    return { data: await this.packList(kind, rows), pagination: buildPagePagination(page, limit, total) };
  }

  async listPublic(kind: BusinessKind, businessId: number) {
    const { listings } = stack(kind);
    const rows = await this.db.instance
      .select(this.listingCardColumns(kind, listings))
      .from(listings)
      .where(and(eq(listings.businessId, businessId), publishableFeedWhere(listings)))
      .orderBy(desc(listings.publishedAt), desc(listings.id));
    const visible = await this.publicListingRows(kind, rows);
    return this.packListCards(kind, visible.rows, visible.buyLinkIds);
  }

  async listPublicPreviews(
    kind: BusinessKind,
    businessIds: number[],
    perBusiness = 3,
    options?: { search?: string },
  ) {
    const empty = {
      previews: new Map<number, Awaited<ReturnType<SupplierListingService["packListCards"]>>>(),
      counts: new Map<number, number>(),
      matchedTitles: new Map<number, string[]>(),
    };
    if (businessIds.length === 0) return empty;
    const needle = options?.search?.trim().toLowerCase() ?? "";
    const { listings } = stack(kind);
    const rows = await this.db.instance
      .select(this.listingCardColumns(kind, listings))
      .from(listings)
      .where(and(inArray(listings.businessId, businessIds), publishableFeedWhere(listings)))
      .orderBy(desc(listings.publishedAt), desc(listings.id));
    const visible = await this.publicListingRows(kind, rows);
    const packed = await this.packListCards(kind, visible.rows, visible.buyLinkIds);
    const grouped = new Map<number, typeof packed>();
    for (const item of packed) {
      const list = grouped.get(item.businessId) ?? [];
      list.push(item);
      grouped.set(item.businessId, list);
    }
    const previews = new Map<number, typeof packed>();
    const counts = new Map<number, number>();
    const matchedTitles = new Map<number, string[]>();
    for (const id of businessIds) {
      const all = grouped.get(id) ?? [];
      const matched = needle
        ? all.filter((item) => item.title.toLowerCase().includes(needle))
        : [];
      const rest = needle
        ? all.filter((item) => !item.title.toLowerCase().includes(needle))
        : all;
      const ordered = needle ? [...matched, ...rest] : all;
      counts.set(id, all.length);
      previews.set(id, ordered.slice(0, perBusiness));
      if (matched.length > 0) {
        matchedTitles.set(
          id,
          [...new Set(matched.map((item) => item.title))].slice(0, 2),
        );
      }
    }
    return { previews, counts, matchedTitles };
  }

  async suggestForFeed(
    kind: BusinessKind,
    search: string,
    limits: { listings?: number; suppliers?: number } = {},
  ) {
    const needle = search.trim();
    const listingLimit = Math.min(Math.max(limits.listings ?? 4, 1), 8);
    const supplierLimit = Math.min(Math.max(limits.suppliers ?? 3, 1), 6);
    if (needle.length < 2) {
      return { listings: [] as const, suppliers: [] as const };
    }

    const { listings } = stack(kind);
    const child = childBusinessProfileTable(kind);
    const listingsTable = supplierListingsTableName(kind);

    const listingRows = await this.db.instance
      .select({
        id: listings.id,
        title: listings.title,
        basePrice: listings.basePrice,
        businessId: listings.businessId,
        businessSlug: businessProfiles.slug,
        businessName: child.name,
        logoPath: child.logoPath,
      })
      .from(listings)
      .innerJoin(businessProfiles, eq(listings.businessId, businessProfiles.id))
      .innerJoin(child, eq(child.businessId, businessProfiles.id))
      .where(
        and(
          publishableFeedWhere(listings),
          persianLike(listings.title, needle),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(child.status, "ACTIVE"),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
        ),
      )
      .orderBy(desc(listings.publishedAt), desc(listings.id))
      .limit(listingLimit);

    const visibleListings = await this.publicListingRows(kind, listingRows);
    const coverByListingId = await this.loadCoverPaths(
      kind,
      visibleListings.rows.map((row) => row.id),
    );

    const listingSuggest = visibleListings.rows.map((row) => {
      const price =
        row.basePrice == null
          ? "توافقی"
          : `${Math.round(Number(row.basePrice)).toLocaleString("fa-IR")} تومان`;
      return {
        id: row.id,
        title: row.title.trim(),
        priceLabel: price,
        imageUrl: toPublicUrl(coverByListingId.get(row.id) ?? null),
        business: {
          id: row.businessId,
          slug: row.businessSlug,
          name: row.businessName?.trim() || "تأمین‌کننده",
        },
      };
    });

    const listingTitleExists = sql`EXISTS (
      SELECT 1 FROM ${sql.raw(listingsTable)} AS listing
      WHERE listing.business_id = ${businessProfiles.id}
        AND listing.status = 'ACTIVE'
        AND listing.approval_status = 'APPROVED'
        AND listing.deleted_at IS NULL
        AND (listing.published_at IS NULL OR listing.published_at <= CURRENT_TIMESTAMP(3))
        AND ${sqlFoldPersianColumn(sql`listing.title`)} LIKE ${persianFoldedLikePattern(needle)}
    )`;
    const listingCountExpr = sql<number>`(
      SELECT COUNT(*) FROM ${sql.raw(listingsTable)} AS listing
      WHERE listing.business_id = ${businessProfiles.id}
        AND listing.status = 'ACTIVE'
        AND listing.approval_status = 'APPROVED'
        AND listing.deleted_at IS NULL
        AND (listing.published_at IS NULL OR listing.published_at <= CURRENT_TIMESTAMP(3))
    )`;

    const supplierRows = await this.db.instance
      .select({
        id: businessProfiles.id,
        slug: businessProfiles.slug,
        name: child.name,
        logoPath: child.logoPath,
        cityId: child.cityId,
        productsCount: listingCountExpr,
      })
      .from(businessProfiles)
      .innerJoin(child, eq(child.businessId, businessProfiles.id))
      .leftJoin(cities, eq(child.cityId, cities.id))
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(child.status, "ACTIVE"),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
          or(persianLike(child.name, needle), listingTitleExists),
        ),
      )
      .orderBy(
        desc(sql<number>`CASE
          WHEN ${sqlFoldPersianColumn(child.name)} LIKE ${`${escapeLikePattern(foldPersianForSearch(needle))}%`} THEN 3
          WHEN ${sqlFoldPersianColumn(child.name)} LIKE ${persianFoldedLikePattern(needle)} THEN 2
          ELSE 1
        END`),
        desc(businessProfiles.trustLevel),
        desc(businessProfiles.id),
      )
      .limit(supplierLimit);

    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      supplierRows.map((row) => row.cityId).filter((id): id is number => id != null),
    );

    const supplierSuggest = supplierRows.map((row) => {
      const location = row.cityId != null ? labels.get(row.cityId) : undefined;
      return {
        id: row.id,
        slug: row.slug,
        name: row.name?.trim() || "تأمین‌کننده",
        logoUrl: toPublicUrl(row.logoPath),
        cityName: location?.cityName ?? null,
        productsCount: Number(row.productsCount) || 0,
      };
    });

    return { listings: listingSuggest, suppliers: supplierSuggest };
  }

  async getPublic(kind: BusinessKind, id: number, slug?: string) {
    const { listings } = stack(kind);
    const [row] = await this.db.instance
      .select()
      .from(listings)
      .where(and(eq(listings.id, id), publishableFeedWhere(listings)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const [parent] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, row.businessId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
        ),
      )
      .limit(1);
    if (!parent) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (slug?.trim() && parent.slug !== slug.trim()) {
      throw new AppError(...ErrorDefinitions.Resource.NotFound);
    }

    await businessServiceInstance.requireActiveChild(kind, row.businessId);
    const child = await businessServiceInstance.findChild(kind, row.businessId);
    const childCityId = child?.cityId ?? null;
    const labels = await locationServiceInstance.getLabelsByCityIds(this.db.instance, childCityId != null ? [childCityId] : []);
    const location = childCityId != null ? labels.get(childCityId) : undefined;
    const buyUrl = await publicBuyUrl(this.db.instance, kind, row.id, parent.listingMode);
    if (parent.listingMode === "BUY_LINK" && !buyUrl) {
      throw new AppError(...ErrorDefinitions.Resource.NotFound);
    }
    const [packed] = await this.packList(kind, [row]);
    const listing = this.serializePublicListing(packed);
    const [ratingByListingId, vodVideo] = await Promise.all([
      this.loadListingRatingAverages(kind, [row.id]),
      videoServiceInstance.getForEntity(videoEntityType(kind), row.id),
    ]);

    return {
      ...listing,
      hasBuyLink: Boolean(buyUrl),
      video: vodVideo ?? listing.video,
      averageScore: ratingByListingId.get(row.id) ?? null,
      business: {
        id: parent.id,
        slug: parent.slug,
        name: child?.name?.trim() || "کسب‌وکار",
        logoUrl: toPublicUrl(child?.logoPath),
        cityName: location?.cityName ?? null,
        provinceName: location?.provinceName ?? null,
        ownerUserId: parent.ownerUserId,
        trustLevel: parent.trustLevel ?? 1,
        listingMode: parent.listingMode,
      },
      stackKind: kind,
    };
  }

  async buyRedirectTarget(kind: BusinessKind, id: number) {
    const { listings } = stack(kind);
    const [row] = await this.db.instance
      .select({ id: listings.id, businessId: listings.businessId, title: listings.title })
      .from(listings)
      .where(and(eq(listings.id, id), publishableFeedWhere(listings)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const [parent] = await this.db.instance
      .select({ listingMode: businessProfiles.listingMode })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, row.businessId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
        ),
      )
      .limit(1);
    const url = parent ? await publicBuyUrl(this.db.instance, kind, row.id, parent.listingMode) : null;
    if (!url) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    const child = await businessServiceInstance.findChild(kind, row.businessId);
    return {
      url,
      storeName: child?.name?.trim() || "فروشگاه",
      title: row.title?.trim() || "",
      logoUrl: toPublicUrl(child?.logoPath),
    };
  }

  async listPublicReviews(kind: BusinessKind, listingId: number) {
    await this.getPublic(kind, listingId);
    const entityType = reviewEntityType(kind);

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
          eq(listingReviews.entityType, entityType),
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

    const scored = reviews.filter((review) => review.score != null && review.score > 0);
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<number, number>;
    for (const review of scored) {
      const star = review.score as number;
      if (star >= 1 && star <= 5) distribution[star] += 1;
    }

    const averageScore =
      scored.length > 0
        ? Math.round((scored.reduce((sum, review) => sum + (review.score ?? 0), 0) / scored.length) * 10) / 10
        : null;

    return {
      reviews,
      summary: {
        total: reviews.filter((review) => review.replyToId == null).length,
        averageScore,
        distribution,
      },
    };
  }

  async createPublicReview(userId: number, kind: BusinessKind, listingId: number, data: CreateSupplierListingReviewSchemaType) {
    await this.getPublic(kind, listingId);
    const entityType = reviewEntityType(kind);

    if (data.replyToId) {
      const [parent] = await this.db.instance
        .select({ id: listingReviews.id })
        .from(listingReviews)
        .where(
          and(
            eq(listingReviews.id, data.replyToId),
            eq(listingReviews.entityType, entityType),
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
        entityType,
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

  private async loadListingRatingAverages(kind: BusinessKind, listingIds: number[]) {
    const averages = new Map<number, number>();
    if (listingIds.length === 0) return averages;

    const entityType = reviewEntityType(kind);
    const rows = await this.db.instance
      .select({
        listingId: listingReviews.entityId,
        score: listingReviews.score,
      })
      .from(listingReviews)
      .where(
        and(
          eq(listingReviews.entityType, entityType),
          inArray(listingReviews.entityId, listingIds),
          eq(listingReviews.approvalStatus, "APPROVED"),
          isNull(listingReviews.deletedAt),
          isNull(listingReviews.replyToId),
        ),
      );

    const scoresByListing = new Map<number, number[]>();
    for (const row of rows) {
      if (row.score == null || row.score <= 0) continue;
      const scores = scoresByListing.get(row.listingId) ?? [];
      scores.push(row.score);
      scoresByListing.set(row.listingId, scores);
    }

    for (const [listingId, scores] of scoresByListing) {
      const averageScore = Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 10) / 10;
      averages.set(listingId, averageScore);
    }

    return averages;
  }

  async create(userId: number, kind: BusinessKind, data: CreateSupplierListingSchemaType, mediaPaths: string[]) {
    const parent = await this.requireOwnedBusiness(userId, kind);
    await businessServiceInstance.requireActiveChild(kind, parent.id);
    if (mediaPaths.length < 1) throw new AppError("حداقل یک تصویر الزامی است.", 400);
    const buyUrl = await planListingBuyLink(this.db.instance, {
      businessId: parent.id,
      kind,
      buyUrl: data.buyUrl,
      phase: "create",
    });

    const commerce = commerceColumns(data);
    const insertedId =
      kind === "PRODUCT"
        ? await this.insertProduct(parent.id, data as CreateProductListingSchemaType, commerce)
        : kind === "INPUTS"
          ? await this.insertInputs(parent.id, data as CreateInputsListingSchemaType, commerce)
          : await this.insertEquipment(parent.id, data as CreateEquipmentListingSchemaType, commerce);

    await this.replaceMedia(kind, insertedId, mediaPaths);
    if (buyUrl) await saveListingBuyLink(this.db.instance, kind, insertedId, buyUrl);
    await videoServiceInstance.linkToEntity(this.db.instance, userId, data.videoPublicId, videoEntityType(kind), insertedId);
    return this.getMine(userId, kind, insertedId);
  }

  /** Admin creates a supplier listing on behalf of a business (same fields as manager create). */
  async adminCreate(
    adminUserId: number,
    kind: BusinessKind,
    data: CreateSupplierListingSchemaType & { businessId: number },
    mediaPaths: string[],
  ) {
    const businessId = data.businessId;
    await businessServiceInstance.requireActiveChild(kind, businessId);
    if (mediaPaths.length < 1) throw new AppError("حداقل یک تصویر الزامی است.", 400);
    const buyUrl = await planListingBuyLink(this.db.instance, {
      businessId,
      kind,
      buyUrl: data.buyUrl,
      phase: "create",
    });

    const commerce = commerceColumns(data);
    const insertedId =
      kind === "PRODUCT"
        ? await this.insertProduct(businessId, data as CreateProductListingSchemaType, commerce)
        : kind === "INPUTS"
          ? await this.insertInputs(businessId, data as CreateInputsListingSchemaType, commerce)
          : await this.insertEquipment(businessId, data as CreateEquipmentListingSchemaType, commerce);

    await this.replaceMedia(kind, insertedId, mediaPaths);
    if (buyUrl) await saveListingBuyLink(this.db.instance, kind, insertedId, buyUrl);
    await videoServiceInstance.linkToEntity(this.db.instance, adminUserId, data.videoPublicId, videoEntityType(kind), insertedId);

    // Admin-created catalog goes live immediately (same as admin owner products).
    const { listings } = stack(kind);
    await this.db.instance
      .update(listings)
      .set({
        approvalStatus: "APPROVED",
        approvalRejectReason: null,
        status: "ACTIVE",
        publishedAt: new Date(),
      })
      .where(eq(listings.id, insertedId));

    return this.getForBusiness(businessId, kind, insertedId);
  }

  async adminList(kind: BusinessKind, query: { page: number; limit: number; approvalStatus?: ApprovalStatus; search?: string }) {
    const { listings } = stack(kind);
    const { page, limit, approvalStatus } = query;
    const needle = query.search?.trim();
    const where = and(
      isNull(listings.deletedAt),
      approvalStatus ? eq(listings.approvalStatus, approvalStatus) : undefined,
      needle ? persianLike(listings.title, needle) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(listings)
        .where(where)
        .orderBy(desc(listings.createdAt), desc(listings.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(listings).where(where),
    ]);

    return { data: await this.packList(kind, rows), pagination: buildPagePagination(page, limit, total) };
  }

  async adminGet(kind: BusinessKind, id: number) {
    const { listings } = stack(kind);
    const [row] = await this.db.instance
      .select()
      .from(listings)
      .where(and(eq(listings.id, id), isNull(listings.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    const packed = await this.packList(kind, [row]);
    const video = await videoServiceInstance.getForEntity(videoEntityType(kind), id);
    return this.withOwnerBuyLink(kind, row.businessId, { ...packed[0], video });
  }

  /** Admin edits listing content. Approval stays as it is; the supplier is not sent back to review. */
  async adminUpdate(
    adminUserId: number,
    kind: BusinessKind,
    id: number,
    data: UpdateSupplierListingSchemaType,
    mediaPaths?: string[],
  ) {
    const { listings } = stack(kind);
    const [current] = await this.db.instance
      .select()
      .from(listings)
      .where(and(eq(listings.id, id), isNull(listings.deletedAt)))
      .limit(1);
    if (!current) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    const buyUrl = await planListingBuyLink(this.db.instance, {
      businessId: current.businessId,
      kind,
      listingId: id,
      buyUrl: data.buyUrl,
      phase: "update",
    });
    const activityCategory = "activityCategory" in current ? current.activityCategory : undefined;
    const contentPatch =
      kind === "PRODUCT"
        ? patchPayload({
            ...commerceColumns(data, true),
            ...this.productExtra(data as UpdateProductListingSchemaType, true),
          })
        : kind === "INPUTS"
          ? patchPayload({
              ...commerceColumns(data, true),
              ...this.inputsExtra(data as UpdateInputsListingSchemaType, activityCategory as InputsActivityCategory, true),
            })
          : patchPayload({
              ...commerceColumns(data, true),
              ...this.equipmentExtra(
                data as UpdateEquipmentListingSchemaType,
                activityCategory as EquipmentActivityCategory,
                true,
              ),
            });

    const payload = patchPayload({
      ...contentPatch,
      status: data.status,
    });
    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(listings).set(payload).where(eq(listings.id, id));
    }

    if (data.keptMediaIds !== undefined || mediaPaths !== undefined) {
      await this.mergeMedia(kind, id, data.keptMediaIds ?? [], mediaPaths ?? []);
    }

    if (data.clearVideo) {
      await videoServiceInstance.unlinkFromEntity(this.db.instance, videoEntityType(kind), id);
    } else if (data.videoPublicId) {
      await videoServiceInstance.linkToEntity(this.db.instance, adminUserId, data.videoPublicId, videoEntityType(kind), id);
    }
    if (buyUrl) await saveListingBuyLink(this.db.instance, kind, id, buyUrl);

    return this.adminGet(kind, id);
  }

  async adminReview(
    kind: BusinessKind,
    id: number,
    body: {
      approvalStatus: ApprovalStatus;
      approvalRejectReason?: string | null;
      status?: "ACTIVE" | "INACTIVE";
      publishedAt?: Date | null;
    },
  ) {
    const before = await this.adminGet(kind, id);
    const { listings } = stack(kind);
    const approvalStatus = body.approvalStatus;
    const payload = patchPayload({
      approvalStatus,
      approvalRejectReason: resolveApprovalRejectReasonPatch(approvalStatus, body.approvalRejectReason),
      status: resolveApprovalStatusPatch(approvalStatus, body.status),
      publishedAt: resolvePublishedAtOnApprove({
        approvalStatus,
        publishedAt: body.publishedAt,
        before: {
          approvalStatus: (before as { approvalStatus?: ApprovalStatus | null }).approvalStatus ?? null,
          publishedAt: (before as { publishedAt?: Date | null }).publishedAt ?? null,
        },
      }),
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(listings).set(payload).where(eq(listings.id, id));
    }
    return this.adminGet(kind, id);
  }

  async getForBusiness(businessId: number, kind: BusinessKind, id: number) {
    const { listings } = stack(kind);
    const [row] = await this.db.instance
      .select()
      .from(listings)
      .where(and(eq(listings.id, id), eq(listings.businessId, businessId), isNull(listings.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    const packed = await this.packList(kind, [row]);
    const video = await videoServiceInstance.getForEntity(videoEntityType(kind), id);
    return this.withOwnerBuyLink(kind, businessId, { ...packed[0], video });
  }

  async update(userId: number, kind: BusinessKind, id: number, data: UpdateSupplierListingSchemaType, mediaPaths?: string[]) {
    const existing = await this.requireOwnedListing(userId, kind, id);
    const buyUrl = await planListingBuyLink(this.db.instance, {
      businessId: existing.businessId,
      kind,
      listingId: existing.id,
      buyUrl: data.buyUrl,
      phase: "update",
    });
    const existingApproval = (existing as { approvalStatus?: ApprovalStatus }).approvalStatus ?? "PENDING";

    const contentPatch =
      kind === "PRODUCT"
        ? patchPayload({
            ...commerceColumns(data, true),
            ...this.productExtra(data as UpdateProductListingSchemaType, true),
          })
        : kind === "INPUTS"
          ? patchPayload({
              ...commerceColumns(data, true),
              ...this.inputsExtra(
                data as UpdateInputsListingSchemaType,
                (existing as typeof inputsSupplierListings.$inferSelect).activityCategory,
                true,
              ),
            })
          : patchPayload({
              ...commerceColumns(data, true),
              ...this.equipmentExtra(
                data as UpdateEquipmentListingSchemaType,
                (existing as typeof equipmentSupplierListings.$inferSelect).activityCategory,
                true,
              ),
            });

    const mediaChanged = data.keptMediaIds !== undefined || mediaPaths !== undefined;
    const videoChanged = data.clearVideo === true || data.videoPublicId !== undefined;
    const contentChanged = Object.keys(contentPatch).length > 0 || mediaChanged || videoChanged;
    const statusOnly = data.status !== undefined && !contentChanged;

    let payload: Record<string, unknown>;
    if (statusOnly) {
      if (data.status === "ACTIVE" && existingApproval !== "APPROVED") {
        throw new AppError("این آگهی هنوز تأیید نشده و قابل انتشار نیست.", 400);
      }
      payload = patchPayload({ status: data.status });
    } else {
      // Content edits return to moderation — cannot self-publish.
      payload = {
        ...contentPatch,
        approvalStatus: "PENDING",
        approvalRejectReason: null,
        status: "INACTIVE",
      };
    }

    if (Object.keys(payload).length > 0) {
      if (kind === "PRODUCT") {
        await this.db.instance.update(productSupplierListings).set(payload).where(eq(productSupplierListings.id, existing.id));
      } else if (kind === "INPUTS") {
        await this.db.instance.update(inputsSupplierListings).set(payload).where(eq(inputsSupplierListings.id, existing.id));
      } else {
        await this.db.instance
          .update(equipmentSupplierListings)
          .set(payload)
          .where(eq(equipmentSupplierListings.id, existing.id));
      }
    }

    if (mediaChanged) {
      await this.mergeMedia(kind, existing.id, data.keptMediaIds ?? [], mediaPaths ?? []);
    }
    if (data.clearVideo) {
      await videoServiceInstance.unlinkFromEntity(this.db.instance, videoEntityType(kind), existing.id);
    } else if (data.videoPublicId !== undefined) {
      await videoServiceInstance.linkToEntity(this.db.instance, userId, data.videoPublicId, videoEntityType(kind), existing.id);
    }
    if (buyUrl) await saveListingBuyLink(this.db.instance, kind, existing.id, buyUrl);
    return this.getMine(userId, kind, id);
  }

  async remove(userId: number, kind: BusinessKind, id: number) {
    const existing = await this.requireOwnedListing(userId, kind, id);
    const { listings } = stack(kind);
    await this.purgeListingMedia(kind, existing.id);
    await softDeleteListingBuyLink(this.db.instance, kind, existing.id);
    await this.db.instance
      .update(listings)
      .set({ deletedAt: new Date(), status: "INACTIVE" })
      .where(eq(listings.id, existing.id));
    void videoServiceInstance.deleteByEntity(videoEntityType(kind), existing.id);
    return { id, deleted: true };
  }

  async getMine(userId: number, kind: BusinessKind, id: number) {
    const row = await this.requireOwnedListing(userId, kind, id);
    const packed = await this.packList(kind, [row]);
    const video = await videoServiceInstance.getForEntity(videoEntityType(kind), id);
    return this.withOwnerBuyLink(kind, row.businessId, { ...packed[0], video });
  }

  private async withOwnerBuyLink<T extends object>(kind: BusinessKind, businessId: number, row: T & { id: number }) {
    const fields = await ownerBuyLinkFields(this.db.instance, kind, businessId, row.id);
    return { ...row, ...fields };
  }

  private async insertProduct(
    businessId: number,
    data: CreateProductListingSchemaType,
    commerce: ReturnType<typeof commerceColumns>,
  ) {
    const extra = this.productExtra(data, false);
    const [inserted] = await this.db.instance
      .insert(productSupplierListings)
      .values({
        businessId,
        title: data.title,
        description: commerce.description ?? null,
        categoryId: commerce.categoryId ?? null,
        unit: data.unit,
        basePrice: commerce.basePrice ?? null,
        discount: commerce.discount ?? null,
        priceUnit: commerce.priceUnit ?? null,
        minOrderQty: commerce.minOrderQty ?? null,
        minOrderUnit: commerce.minOrderUnit ?? null,
        capacityNotes: commerce.capacityNotes ?? null,
        capacityAmount: commerce.capacityAmount ?? null,
        capacityUnit: commerce.capacityUnit ?? null,
        capacityPeriod: commerce.capacityPeriod ?? null,
        seasonalityNotes: extra.seasonalityNotes ?? null,
        packagingNotes: extra.packagingNotes ?? null,
        variety: extra.variety ?? null,
        grade: extra.grade ?? null,
        originRegion: extra.originRegion ?? null,
        moistureNotes: extra.moistureNotes ?? null,
        status: "INACTIVE",
        approvalStatus: "PENDING",
        approvalRejectReason: null,
        availabilityStatus: commerce.availabilityStatus ?? "READY",
        publishedAt: null,
      })
      .$returningId();
    return inserted.id;
  }

  private async insertInputs(
    businessId: number,
    data: CreateInputsListingSchemaType,
    commerce: ReturnType<typeof commerceColumns>,
  ) {
    const extra = this.inputsExtra(data, data.activityCategory, false);
    const [inserted] = await this.db.instance
      .insert(inputsSupplierListings)
      .values({
        businessId,
        title: data.title,
        description: commerce.description ?? null,
        categoryId: commerce.categoryId ?? null,
        unit: data.unit,
        basePrice: commerce.basePrice ?? null,
        discount: commerce.discount ?? null,
        priceUnit: commerce.priceUnit ?? null,
        minOrderQty: commerce.minOrderQty ?? null,
        minOrderUnit: commerce.minOrderUnit ?? null,
        capacityNotes: commerce.capacityNotes ?? null,
        capacityAmount: commerce.capacityAmount ?? null,
        capacityUnit: commerce.capacityUnit ?? null,
        capacityPeriod: commerce.capacityPeriod ?? null,
        activityCategory: extra.activityCategory ?? data.activityCategory,
        brand: extra.brand ?? null,
        originType: extra.originType ?? null,
        originCountry: extra.originCountry ?? null,
        itemCondition: extra.itemCondition ?? null,
        packSize: extra.packSize ?? null,
        specs: extra.specs ?? {},
        status: "INACTIVE",
        approvalStatus: "PENDING",
        approvalRejectReason: null,
        availabilityStatus: commerce.availabilityStatus ?? "READY",
        publishedAt: null,
      })
      .$returningId();
    return inserted.id;
  }

  private async insertEquipment(
    businessId: number,
    data: CreateEquipmentListingSchemaType,
    commerce: ReturnType<typeof commerceColumns>,
  ) {
    const extra = this.equipmentExtra(data, data.activityCategory, false);
    const [inserted] = await this.db.instance
      .insert(equipmentSupplierListings)
      .values({
        businessId,
        title: data.title,
        description: commerce.description ?? null,
        categoryId: commerce.categoryId ?? null,
        unit: data.unit,
        basePrice: commerce.basePrice ?? null,
        discount: commerce.discount ?? null,
        priceUnit: commerce.priceUnit ?? null,
        minOrderQty: commerce.minOrderQty ?? null,
        minOrderUnit: commerce.minOrderUnit ?? null,
        capacityNotes: commerce.capacityNotes ?? null,
        capacityAmount: commerce.capacityAmount ?? null,
        capacityUnit: commerce.capacityUnit ?? null,
        capacityPeriod: commerce.capacityPeriod ?? null,
        activityCategory: extra.activityCategory ?? data.activityCategory,
        brand: extra.brand ?? null,
        originType: extra.originType ?? null,
        originCountry: extra.originCountry ?? null,
        itemCondition: extra.itemCondition ?? "NEW",
        packSize: extra.packSize ?? null,
        specs: extra.specs ?? {},
        status: "INACTIVE",
        approvalStatus: "PENDING",
        approvalRejectReason: null,
        availabilityStatus: commerce.availabilityStatus ?? "READY",
        publishedAt: null,
      })
      .$returningId();
    return inserted.id;
  }

  private productExtra(data: CreateProductListingSchemaType | UpdateProductListingSchemaType, partial: boolean) {
    return {
      variety: data.variety,
      grade: data.grade,
      originRegion: data.originRegion,
      moistureNotes: data.moistureNotes,
      seasonalityNotes: data.seasonalityNotes,
      packagingNotes: data.packagingNotes,
      ...(partial ? {} : {}),
    };
  }

  private inputsExtra(
    data: CreateInputsListingSchemaType | UpdateInputsListingSchemaType,
    fallbackActivity: InputsActivityCategory,
    partial: boolean,
  ) {
    const activity = (data.activityCategory ?? fallbackActivity) as InputsActivityCategory;
    return {
      activityCategory: data.activityCategory === undefined && partial ? undefined : activity,
      brand: data.brand,
      originType: data.originType === undefined && partial ? undefined : (data.originType ?? null),
      originCountry: data.originCountry === undefined && partial ? undefined : data.originCountry?.trim() || null,
      itemCondition: data.itemCondition === undefined && partial ? undefined : (data.itemCondition ?? null),
      packSize: data.packSize,
      specs:
        data.specs === undefined && partial
          ? undefined
          : pickInputsListingSpecs(activity, (data.specs ?? {}) as Record<string, unknown>),
    };
  }

  private equipmentExtra(
    data: CreateEquipmentListingSchemaType | UpdateEquipmentListingSchemaType,
    fallbackActivity: EquipmentActivityCategory,
    partial: boolean,
  ) {
    const activity = (data.activityCategory ?? fallbackActivity) as EquipmentActivityCategory;
    return {
      activityCategory: data.activityCategory === undefined && partial ? undefined : activity,
      brand: data.brand,
      originType: data.originType === undefined && partial ? undefined : (data.originType ?? null),
      originCountry: data.originCountry === undefined && partial ? undefined : data.originCountry?.trim() || null,
      itemCondition: data.itemCondition === undefined && partial ? undefined : (data.itemCondition ?? "NEW"),
      packSize: data.packSize,
      specs:
        data.specs === undefined && partial
          ? undefined
          : pickEquipmentListingSpecs(activity, (data.specs ?? {}) as Record<string, unknown>),
    };
  }

  private async purgeListingMedia(kind: BusinessKind, listingId: number) {
    const { media } = stack(kind);
    const rows = await this.db.instance
      .select({ id: media.id, filePath: media.filePath })
      .from(media)
      .where(and(eq(media.listingId, listingId), isNull(media.deletedAt)));

    for (const row of rows) {
      const fsPath = toFsPath(row.filePath);
      if (!fsPath) continue;
      try {
        uploadMiddleware.deleteFile(fsPath);
      } catch {
        // best-effort — listing removal must not fail because of disk cleanup
      }
    }

    if (rows.length > 0) {
      await this.db.instance
        .update(media)
        .set({ deletedAt: new Date() })
        .where(and(eq(media.listingId, listingId), isNull(media.deletedAt)));
    }
  }

  private async replaceMedia(kind: BusinessKind, listingId: number, paths: string[]) {
    const { media } = stack(kind);
    await this.db.instance.update(media).set({ deletedAt: new Date() }).where(eq(media.listingId, listingId));
    if (paths.length === 0) return;
    await this.db.instance
      .insert(media)
      .values(paths.map((filePath, sortOrder) => ({ listingId, filePath, sortOrder, mediaKind: "IMAGE" as const })));
  }

  private async mergeMedia(kind: BusinessKind, listingId: number, keptIds: number[], newPaths: string[]) {
    const { media } = stack(kind);
    const existing = await this.db.instance
      .select({ id: media.id })
      .from(media)
      .where(and(eq(media.listingId, listingId), isNull(media.deletedAt)));
    const keep = new Set(keptIds);
    const toDelete = existing.filter((row) => !keep.has(row.id)).map((row) => row.id);
    if (toDelete.length > 0) {
      await this.db.instance.update(media).set({ deletedAt: new Date() }).where(inArray(media.id, toDelete));
    }
    if (newPaths.length > 0) {
      const start = existing.length - toDelete.length;
      await this.db.instance
        .insert(media)
        .values(
          newPaths.map((filePath, index) => ({ listingId, filePath, sortOrder: start + index, mediaKind: "IMAGE" as const })),
        );
    }
  }

  private listingCardColumns(kind: BusinessKind, listings: ListingTable) {
    const base = {
      id: listings.id,
      businessId: listings.businessId,
      title: listings.title,
      basePrice: listings.basePrice,
      discount: listings.discount,
      priceUnit: listings.priceUnit,
      unit: listings.unit,
      minOrderQty: listings.minOrderQty,
      minOrderUnit: listings.minOrderUnit,
      capacityAmount: listings.capacityAmount,
      capacityUnit: listings.capacityUnit,
      capacityPeriod: listings.capacityPeriod,
      availabilityStatus: listings.availabilityStatus,
    };
    if (kind === "PRODUCT") return base;
    const catalog = listings as typeof inputsSupplierListings;
    return {
      ...base,
      brand: catalog.brand,
      packSize: catalog.packSize,
      activityCategory: catalog.activityCategory,
      itemCondition: catalog.itemCondition,
      originType: catalog.originType,
      specs: catalog.specs,
    };
  }

  private async loadCoverPaths(kind: BusinessKind, listingIds: number[]) {
    const coverByListingId = new Map<number, string>();
    if (listingIds.length === 0) return coverByListingId;

    const { media } = stack(kind);
    const mediaRows = await this.db.instance
      .select({
        listingId: media.listingId,
        filePath: media.filePath,
      })
      .from(media)
      .where(and(inArray(media.listingId, listingIds), isNull(media.deletedAt)))
      .orderBy(asc(media.sortOrder), asc(media.id));

    for (const row of mediaRows) {
      if (!coverByListingId.has(row.listingId)) {
        coverByListingId.set(row.listingId, row.filePath);
      }
    }

    return coverByListingId;
  }

  private async packListCards(
    kind: BusinessKind,
    rows: Array<{
      id: number;
      businessId: number;
      title: string;
      basePrice: string | null;
      discount?: string | null;
      priceUnit: string | null;
      unit: string;
      minOrderQty: string | null;
      minOrderUnit: string | null;
      capacityAmount?: string | null;
      capacityUnit?: string | null;
      capacityPeriod?: string | null;
      availabilityStatus?: string | null;
      brand?: string | null;
      packSize?: string | null;
      activityCategory?: string | null;
      itemCondition?: string | null;
      originType?: string | null;
      specs?: Record<string, string> | null;
    }>,
    buyLinkIds?: Set<number>,
  ) {
    const coverByListingId = await this.loadCoverPaths(
      kind,
      rows.map((row) => row.id),
    );
    const ratingByListingId = await this.loadListingRatingAverages(
      kind,
      rows.map((row) => row.id),
    );

    return rows.map((row) => ({
      id: row.id,
      businessId: row.businessId,
      title: row.title.trim(),
      basePrice: row.basePrice,
      discount: row.basePrice == null ? null : (row.discount ?? null),
      priceUnit: row.priceUnit,
      unit: row.unit,
      minOrderQty: row.minOrderQty,
      minOrderUnit: row.minOrderUnit,
      capacityAmount: row.capacityAmount ?? null,
      capacityUnit: row.capacityUnit ?? null,
      capacityPeriod: row.capacityPeriod ?? null,
      availabilityStatus: row.availabilityStatus ?? "READY",
      brand: row.brand?.trim() || null,
      packSize: row.packSize?.trim() || null,
      activityCategory: row.activityCategory ?? null,
      itemCondition: row.itemCondition ?? null,
      originType: row.originType ?? null,
      specs: row.specs ?? null,
      coverImage: toPublicUrl(coverByListingId.get(row.id) ?? null),
      averageScore: ratingByListingId.get(row.id) ?? null,
      kind: "SUPPLIER_CATALOG" as const,
      priceOnRequest: row.basePrice == null,
      hasBuyLink: buyLinkIds?.has(row.id) ?? false,
    }));
  }

  private async publicListingRows<T extends { id: number; businessId: number }>(kind: BusinessKind, rows: T[]) {
    if (rows.length === 0) return { rows, buyLinkIds: new Set<number>() };
    const businessIds = [...new Set(rows.map((row) => row.businessId))];
    const verifiedParents = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(
        and(
          inArray(businessProfiles.id, businessIds),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
        ),
      );
    const verifiedIds = new Set(verifiedParents.map((row) => row.id));
    const trustedRows = rows.filter((row) => verifiedIds.has(row.businessId));
    if (trustedRows.length === 0) return { rows: [], buyLinkIds: new Set<number>() };
    const trustedBusinessIds = [...verifiedIds];
    const [modes, linkIds] = await Promise.all([
      listingModesForBusinesses(this.db.instance, trustedBusinessIds),
      activeBuyLinkIdSet(
        this.db.instance,
        kind,
        trustedRows.map((row) => row.id),
      ),
    ]);
    const visible = trustedRows.filter((row) => {
      const mode = modes.get(row.businessId) ?? "INQUIRY";
      if (mode !== "BUY_LINK") return true;
      return linkIds.has(row.id);
    });
    const buyLinkIds = new Set<number>();
    for (const row of visible) {
      if ((modes.get(row.businessId) ?? "INQUIRY") === "BUY_LINK" && linkIds.has(row.id)) {
        buyLinkIds.add(row.id);
      }
    }
    return { rows: visible, buyLinkIds };
  }

  private serializePublicListing(row: PackedListingRow) {
    const media = (row.media ?? []).map((item) => {
      const path = toStoredPublicPath(item.filePath);
      return {
        id: item.id,
        path,
        url: toPublicUrl(item.filePath),
        mediaKind: item.mediaKind,
        sortOrder: item.sortOrder,
      };
    });
    const images = media
      .filter((item) => item.mediaKind === "IMAGE" && item.url)
      .map((item) => ({ id: item.id, url: item.url!, path: item.path }));
    const videoMedia = media.find((item) => item.mediaKind === "VIDEO" && item.url);

    return {
      ...row,
      coverImage: toPublicUrl(row.coverImage),
      media,
      images,
      video: videoMedia
        ? {
            url: videoMedia.url,
            path: videoMedia.path,
            mediaKind: "VIDEO" as const,
          }
        : null,
    };
  }

  private async packList(kind: BusinessKind, rows: Array<{ id: number }>) {
    const { media } = stack(kind);
    const ids = rows.map((r) => r.id);
    const mediaRows =
      ids.length === 0
        ? []
        : await this.db.instance
            .select()
            .from(media)
            .where(and(inArray(media.listingId, ids), isNull(media.deletedAt)))
            .orderBy(asc(media.sortOrder));
    const byListing = new Map<number, typeof mediaRows>();
    for (const item of mediaRows) {
      const list = byListing.get(item.listingId) ?? [];
      list.push(item);
      byListing.set(item.listingId, list);
    }
    return rows.map((row) => {
      const basePrice = (row as { basePrice?: string | number | null }).basePrice;
      const discount = (row as { discount?: string | number | null }).discount;
      return {
        ...row,
        media: byListing.get(row.id) ?? [],
        coverImage: byListing.get(row.id)?.[0]?.filePath ?? null,
        kind: "SUPPLIER_CATALOG" as const,
        priceOnRequest: basePrice == null,
        discount: basePrice == null ? null : (discount ?? null),
      };
    });
  }

  private async requireOwnedBusiness(userId: number, kind: BusinessKind) {
    const parent = await businessServiceInstance.findOwnedBusinessForKind(userId, kind);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    if (parent.status === "SUSPENDED") throw new AppError("این کسب‌وکار مسدود است.", 403);
    return parent;
  }

  private async requireOwnedListing(userId: number, kind: BusinessKind, id: number) {
    const parent = await this.requireOwnedBusiness(userId, kind);
    const { listings } = stack(kind);
    const [row] = await this.db.instance
      .select()
      .from(listings)
      .where(and(eq(listings.id, id), eq(listings.businessId, parent.id), isNull(listings.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }
}

export const supplierListingServiceInstance = new SupplierListingService(dbServiceInstance);
