import { and, asc, avg, count, desc, eq, exists, inArray, isNull, like, lte, ne, or, sql } from "drizzle-orm";

import {
  businessEquipmentOfferings,
  businessProfiles,
  businessSupplierProfiles,
  businessTypeMembers,
  businessTypes,
  cities,
  listingReviews,
  marketplaceOrders,
  ownerProductRegistrations,
  provinces,
  supplierApplications,
  supplierProductMedia,
  supplierProducts,
  users,
} from "@/config";
import { ErrorDefinitions, parseJsonArray, parseStringArray, patchPayload, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import type { UploadedFileDetails } from "@/common/types/express";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { fetchOwnerProductCoverMap } from "@modules/listing/listing-media.utils";
import { enrichListingPromotion, promotionPinOrder } from "@modules/listing-promotion/listing-promotion.utils";
import { parseActivityScopes, parseSupplierRoles, splitActivityScopes } from "@modules/supplier-application/supplier-application.utils";
import { videoServiceInstance } from "@modules/video/video.service";
import { buildBusinessMedia } from "@modules/business/business-media.utils";
import { touchBusinessLastActive } from "@modules/business/business-activity.utils";
import { businessCoworkerServiceInstance } from "@modules/business-coworker/business-coworker.service";
import { businessFollowServiceInstance } from "@modules/business-follow/business-follow.service";

import type {
  BusinessPublicListQuerySchemaType,
  CreateBusinessReviewSchemaType,
  UpdateMyBusinessSchemaType,
} from "@modules/business/business.dto";

export class BusinessService {
  constructor(private readonly db: DBService) {}

  async getMine(userId: number) {
    const profiles = await this.db.instance
      .select({
        profile: businessProfiles,
        cityName: cities.name,
        provinceName: provinces.name,
      })
      .from(businessProfiles)
      .leftJoin(cities, eq(businessProfiles.cityId, cities.id))
      .leftJoin(provinces, eq(businessProfiles.provinceId, provinces.id))
      .where(and(eq(businessProfiles.ownerUserId, userId), isNull(businessProfiles.deletedAt)))
      .orderBy(desc(businessProfiles.createdAt));

    const businesses = await Promise.all(
      profiles.map(async (row) => {
        const [types, productCount, equipmentOfferings, video, followersCount] = await Promise.all([
          this.fetchBusinessTypes(row.profile.id),
          this.countBusinessProducts(row.profile.id, true, row.profile.kind),
          this.fetchEquipmentOfferingsPreview(row.profile.id),
          videoServiceInstance.getForEntity("BUSINESS", row.profile.id),
          businessFollowServiceInstance.followersCount(row.profile.id),
        ]);
        const media = buildBusinessMedia({
          logoPath: row.profile.logoPath,
          coverPath: row.profile.coverPath,
          galleryPaths: row.profile.galleryPaths,
          video,
        });
        return {
          ...row.profile,
          kind: row.profile.kind ?? "SUPPLIER",
          applicationCategory: row.profile.kind ?? "SUPPLIER",
          offeredServices: parseStringArray(row.profile.offeredServices),
          equipmentCapabilities: parseJsonArray<"DRONE" | "COMBINE">(row.profile.equipmentCapabilities).filter(
            (item): item is "DRONE" | "COMBINE" => item === "DRONE" || item === "COMBINE",
          ),
          media,
          logoPath: media.logoUrl,
          coverPath: media.coverUrl,
          galleryPaths: media.galleryUrls,
          video: media.video,
          videoPublicId: media.videoPublicId,
          hasVideo: media.hasVideo,
          cityName: row.cityName,
          provinceName: row.provinceName,
          types,
          productCount,
          equipmentOfferings,
          equipmentCount: equipmentOfferings.length,
          followersCount,
        };
      }),
    );

    return { businesses };
  }

  async getMineById(userId: number, businessId: number) {
    const profile = await this.findOwnedProfileById(userId, businessId, { required: true });
    const [[types, productCount], location, products, equipmentOfferings, supplierExt, video, followersCount] =
      await Promise.all([
        Promise.all([
          this.fetchBusinessTypes(profile.id),
          this.countBusinessProducts(profile.id, true, profile.kind),
        ]),
        this.fetchLocationNames(profile.provinceId, profile.cityId),
        this.fetchOwnedProducts(profile.id, profile.kind),
        this.fetchEquipmentOfferingsPreview(profile.id),
        this.fetchSupplierExtension(profile.id),
        videoServiceInstance.getForEntity("BUSINESS", profile.id),
        businessFollowServiceInstance.followersCount(profile.id),
      ]);

    const media = buildBusinessMedia({
      logoPath: profile.logoPath,
      coverPath: profile.coverPath,
      galleryPaths: profile.galleryPaths,
      video,
    });

    return enrichListingPromotion({
      ...profile,
      latitude: profile.latitude != null ? Number(profile.latitude) : null,
      longitude: profile.longitude != null ? Number(profile.longitude) : null,
      serviceRadiusKm: profile.serviceRadiusKm != null ? Number(profile.serviceRadiusKm) : null,
      offeredServices: parseStringArray(supplierExt?.offeredServices ?? profile.offeredServices),
      equipmentCapabilities: parseJsonArray<"DRONE" | "COMBINE">(profile.equipmentCapabilities).filter(
        (item): item is "DRONE" | "COMBINE" => item === "DRONE" || item === "COMBINE",
      ),
      interestTags: parseStringArray(supplierExt?.interestTags),
      coverageNotes: supplierExt?.coverageNotes ?? profile.coverageNotes,
      supplierRoles: parseSupplierRoles(supplierExt?.supplierRoles),
      activityScopes: parseActivityScopes(supplierExt?.activityScopes),
      ...splitActivityScopes(parseActivityScopes(supplierExt?.activityScopes)),
      specialtyProfile: supplierExt?.specialtyProfile ?? null,
      specialtyCompletedAt: supplierExt?.specialtyCompletedAt ?? null,
      media,
      logoPath: media.logoUrl,
      coverPath: media.coverUrl,
      galleryPaths: media.galleryUrls,
      video: media.video,
      videoPublicId: media.videoPublicId,
      profileCompletionPercent: this.computeProfileCompletion({
        profile,
        supplierExt,
        productCount,
      }),
      ...location,
      types,
      productCount,
      products,
      equipmentOfferings,
      equipmentCount: equipmentOfferings.length,
      followersCount,
    });
  }

  async updateMineById(
    userId: number,
    businessId: number,
    data: UpdateMyBusinessSchemaType,
    media?: {
      gallery?: UploadedFileDetails[];
      logo?: UploadedFileDetails | null;
      cover?: UploadedFileDetails | null;
    },
  ) {
    const profile = await this.findOwnedProfileById(userId, businessId, { required: true });

    if (profile.status !== "ACTIVE") {
      throw new AppError("فقط کسب‌وکارهای فعال قابل ویرایش هستند.", 400);
    }

    const galleryFiles = media?.gallery ?? [];
    const currentGallery = parseStringArray(profile.galleryPaths);
    const keptSet = new Set((data.keptGalleryPaths ?? []).map((path) => path.trim()).filter(Boolean));
    const retainedGallery =
      data.keptGalleryPaths != null
        ? currentGallery.filter((path) => {
            const publicPath = toPublicStoragePath(path) ?? path;
            return keptSet.has(path) || keptSet.has(publicPath);
          })
        : currentGallery;
    const nextGallery = [...retainedGallery, ...galleryFiles.map((file) => file.path)].slice(0, 12);

    const hasMediaChange =
      galleryFiles.length > 0 || data.keptGalleryPaths != null || Boolean(media?.logo) || Boolean(media?.cover);

    const payload = patchPayload({
      name: data.name,
      description: data.description,
      contactPhone: data.contactPhone,
      contactEmail: data.contactEmail,
      websiteUrl: data.websiteUrl,
      instagramUrl: data.instagramUrl,
      telegramUrl: data.telegramUrl,
      whatsappPhone: data.whatsappPhone,
      addressLine: data.addressLine,
      operatingHours: data.operatingHours,
      offeredServices: data.offeredServices,
      yearsOfExperience: data.yearsOfExperience,
      licensesNotes: data.licensesNotes,
      insuranceNotes: data.insuranceNotes,
      equipmentCapabilities: data.equipmentCapabilities,
      provinceId: data.provinceId,
      cityId: data.cityId,
      coverageNotes: data.coverageNotes,
      latitude: toDecimalString(data.latitude),
      longitude: toDecimalString(data.longitude),
      serviceRadiusKm: toDecimalString(data.serviceRadiusKm),
      logoPath: media?.logo?.path,
      coverPath: media?.cover?.path,
      galleryPaths: hasMediaChange ? nextGallery : undefined,
    });

    await this.db.instance.transaction(async (tx) => {
      if (Object.keys(payload).length > 0) {
        await tx.update(businessProfiles).set(payload).where(eq(businessProfiles.id, profile.id));
      }

      if (
        profile.kind === "SUPPLIER" &&
        (data.specialtyProfile !== undefined ||
          data.markSpecialtyComplete !== undefined ||
          data.offeredServices !== undefined ||
          data.coverageNotes !== undefined ||
          data.whatsappPhone !== undefined)
      ) {
        const supplierPatch = patchPayload({
          specialtyProfile: data.specialtyProfile === null ? null : data.specialtyProfile,
          specialtyCompletedAt: data.markSpecialtyComplete ? new Date() : undefined,
          offeredServices: data.offeredServices,
          coverageNotes: data.coverageNotes,
          whatsappPhone: data.whatsappPhone,
        });
        if (Object.keys(supplierPatch).length > 0) {
          await tx.update(businessSupplierProfiles).set(supplierPatch).where(eq(businessSupplierProfiles.businessId, profile.id));
        }
      }

      if (data.clearVideo) {
        await videoServiceInstance.unlinkFromEntity(tx, "BUSINESS", profile.id);
      } else if (data.videoPublicId) {
        await videoServiceInstance.unlinkFromEntity(tx, "BUSINESS", profile.id);
        await videoServiceInstance.linkToEntity(tx, userId, data.videoPublicId, "BUSINESS", profile.id);
      }

      await touchBusinessLastActive(tx, profile.id);
    });

    return this.getMineById(userId, businessId);
  }

  async listPublicSuppliers(query: BusinessPublicListQuerySchemaType) {
    const { page, limit, search, provinceId, cityId, equipmentKind, supplierRole, verified, hasProducts, sort } =
      query;
    const offset = page * limit;

    // Product-supplier marketplace (/suppliers) must not mix in drone/combine operators.
    // Pass equipmentKind to list equipment-capable businesses instead.
    const equipmentFilter = equipmentKind
      ? or(
          eq(businessProfiles.kind, equipmentKind),
          sql`JSON_CONTAINS(COALESCE(${businessProfiles.equipmentCapabilities}, JSON_ARRAY()), ${`"${equipmentKind}"`})`,
          exists(
            this.db.instance
              .select({ one: sql`1` })
              .from(businessEquipmentOfferings)
              .where(
                and(
                  eq(businessEquipmentOfferings.businessId, businessProfiles.id),
                  eq(businessEquipmentOfferings.equipmentKind, equipmentKind),
                  eq(businessEquipmentOfferings.status, "ACTIVE"),
                  isNull(businessEquipmentOfferings.deletedAt),
                ),
              ),
          ),
        )
      : eq(businessProfiles.kind, "SUPPLIER");

    const where = and(
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      equipmentFilter,
      cityId ? eq(businessProfiles.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      supplierRole
        ? sql`JSON_CONTAINS(COALESCE(${businessSupplierProfiles.supplierRoles}, JSON_ARRAY()), ${`"${supplierRole}"`})`
        : undefined,
      verified ? sql`${businessProfiles.trustLevel} >= 2` : undefined,
      hasProducts
        ? exists(
            this.db.instance
              .select({ one: sql`1` })
              .from(supplierProducts)
              .where(
                and(
                  eq(supplierProducts.businessId, businessProfiles.id),
                  eq(supplierProducts.status, "ACTIVE"),
                  isNull(supplierProducts.deletedAt),
                ),
              ),
          )
        : undefined,
      search
        ? or(
            like(users.firstName, `%${search}%`),
            like(users.lastName, `%${search}%`),
            like(users.phone, `%${search}%`),
            like(businessProfiles.description, `%${search}%`),
            like(businessProfiles.name, `%${search}%`),
          )
        : undefined,
    );

    const pinOrder = promotionPinOrder(businessProfiles);
    const defaultOrder = [
      pinOrder,
      desc(businessProfiles.trustLevel),
      desc(
        sql`COALESCE(${businessProfiles.lastActiveAt}, ${businessProfiles.publishedAt}, ${businessProfiles.createdAt})`,
      ),
      desc(businessProfiles.id),
    ] as const;

    const orderBy =
      sort === "newest"
        ? [pinOrder, desc(businessProfiles.createdAt), desc(businessProfiles.id)]
        : sort === "experience"
          ? [
              pinOrder,
              desc(
                sql`COALESCE(${businessSupplierProfiles.yearsOfExperience}, ${businessProfiles.yearsOfExperience}, 0)`,
              ),
              desc(businessProfiles.trustLevel),
              desc(businessProfiles.id),
            ]
          : sort === "rating"
            ? [
                pinOrder,
                desc(sql`(
                  SELECT COALESCE(AVG(${listingReviews.score}), 0)
                  FROM ${listingReviews}
                  WHERE ${listingReviews.entityType} = 'BUSINESS'
                    AND ${listingReviews.entityId} = ${businessProfiles.id}
                    AND ${listingReviews.approvalStatus} = 'APPROVED'
                    AND ${listingReviews.deletedAt} IS NULL
                    AND ${listingReviews.replyToId} IS NULL
                    AND ${listingReviews.score} IS NOT NULL
                    AND ${listingReviews.score} > 0
                )`),
                desc(businessProfiles.trustLevel),
                desc(businessProfiles.id),
              ]
            : sort === "products"
              ? [
                  pinOrder,
                  desc(sql`(
                    SELECT COUNT(*)
                    FROM ${supplierProducts}
                    WHERE ${supplierProducts.businessId} = ${businessProfiles.id}
                      AND ${supplierProducts.status} = 'ACTIVE'
                      AND ${supplierProducts.deletedAt} IS NULL
                  )`),
                  desc(businessProfiles.trustLevel),
                  desc(businessProfiles.id),
                ]
              : defaultOrder;

    const baseQuery = this.db.instance
      .select({
        id: businessProfiles.id,
        ownerUserId: businessProfiles.ownerUserId,
        name: businessProfiles.name,
        slug: businessProfiles.slug,
        kind: businessProfiles.kind,
        logoPath: businessProfiles.logoPath,
        yearsOfExperience: businessProfiles.yearsOfExperience,
        provinceId: businessProfiles.provinceId,
        cityId: businessProfiles.cityId,
        supplierRoles: businessSupplierProfiles.supplierRoles,
        trustLevel: businessProfiles.trustLevel,
        createdAt: businessProfiles.createdAt,
        cityName: cities.name,
        provinceName: provinces.name,
        ownerAvatar: users.avatar,
        ownerIsVerified: users.isVerified,
      })
      .from(businessProfiles)
      .innerJoin(users, eq(businessProfiles.ownerUserId, users.id))
      .leftJoin(cities, eq(businessProfiles.cityId, cities.id))
      .leftJoin(provinces, eq(businessProfiles.provinceId, provinces.id))
      .leftJoin(businessSupplierProfiles, eq(businessSupplierProfiles.businessId, businessProfiles.id))
      .where(where)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset);

    const countQuery = this.db.instance
      .select({ total: count() })
      .from(businessProfiles)
      .innerJoin(users, eq(businessProfiles.ownerUserId, users.id))
      .leftJoin(cities, eq(businessProfiles.cityId, cities.id))
      .leftJoin(businessSupplierProfiles, eq(businessSupplierProfiles.businessId, businessProfiles.id))
      .where(where);

    const [rows, [{ total }]] = await Promise.all([baseQuery, countQuery]);
    const [productsByBusiness, reviewStatsByBusiness] = await Promise.all([
      this.fetchProductsPreview(
        rows.map((row) => ({ id: row.id, ownerUserId: row.ownerUserId })),
        3,
      ),
      this.fetchReviewStatsByBusinessIds(rows.map((row) => row.id)),
    ]);

    return {
      data: rows.map((row) => {
        const productsEntry = productsByBusiness.get(row.id);
        const reviewStats = reviewStatsByBusiness.get(row.id) ?? { reviewsCount: 0, averageScore: null };
        const logoUrl = toPublicStoragePath(row.logoPath) ?? row.logoPath ?? null;
        const ownerAvatarUrl = toPublicStoragePath(row.ownerAvatar) ?? row.ownerAvatar ?? null;
        const displayLogoUrl = logoUrl || ownerAvatarUrl;

        return {
          id: row.id,
          ownerUserId: row.ownerUserId,
          slug: row.slug,
          kind: row.kind ?? "SUPPLIER",
          name: row.name,
          logoPath: displayLogoUrl,
          cityId: row.cityId,
          provinceId: row.provinceId,
          cityName: row.cityName,
          provinceName: row.provinceName,
          supplierRoles: parseSupplierRoles(row.supplierRoles),
          yearsOfExperience: row.yearsOfExperience,
          trustLevel: row.trustLevel ?? 1,
          createdAt: row.createdAt,
          media: {
            logoUrl,
            displayLogoUrl,
            ownerAvatarUrl,
          },
          owner: {
            id: row.ownerUserId,
            avatar: row.ownerAvatar,
            isVerified: row.ownerIsVerified,
          },
          products: productsEntry?.items ?? [],
          productsCount: productsEntry?.count ?? 0,
          stats: {
            reviewsCount: reviewStats.reviewsCount,
            averageScore: reviewStats.averageScore,
          },
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getPublicBySlug(slug: string, viewerId: number | null = null) {
    const [row] = await this.db.instance
      .select({
        profile: businessProfiles,
        cityName: cities.name,
        provinceName: provinces.name,
        ownerFirstName: users.firstName,
        ownerLastName: users.lastName,
        ownerPhone: users.phone,
        ownerAvatar: users.avatar,
        ownerIsVerified: users.isVerified,
      })
      .from(businessProfiles)
      .innerJoin(users, eq(businessProfiles.ownerUserId, users.id))
      .leftJoin(cities, eq(businessProfiles.cityId, cities.id))
      .leftJoin(provinces, eq(businessProfiles.provinceId, provinces.id))
      .where(and(eq(businessProfiles.slug, slug), eq(businessProfiles.status, "ACTIVE"), isNull(businessProfiles.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const profile = row.profile;

    const [types, productsEntry, stats, interestTags, recentReviews, equipmentOfferings, supplierExt, video, followersCount, isFollowing, coworkers] =
      await Promise.all([
        this.fetchBusinessTypes(profile.id),
        this.fetchProductsPreview([{ id: profile.id, ownerUserId: profile.ownerUserId }], 12),
        this.fetchTrustStats(profile.id, profile.ownerUserId),
        this.fetchInterestTags(profile.sourceApplicationId, profile.id),
        this.fetchRecentProductReviews(profile.id, 10),
        this.fetchEquipmentOfferingsPreview(profile.id),
        this.fetchSupplierExtension(profile.id),
        videoServiceInstance.getForEntity("BUSINESS", profile.id),
        businessFollowServiceInstance.followersCount(profile.id),
        viewerId != null && viewerId !== profile.ownerUserId
          ? businessFollowServiceInstance.isFollowing(viewerId, profile.id)
          : Promise.resolve(false),
        businessCoworkerServiceInstance.listPublic(profile.id).catch(() => []),
      ]);
    const productsMeta = productsEntry.get(profile.id);
    const media = buildBusinessMedia({
      logoPath: profile.logoPath,
      coverPath: profile.coverPath,
      galleryPaths: profile.galleryPaths,
      ownerAvatar: row.ownerAvatar,
      video,
    });

    return enrichListingPromotion({
      ...profile,
      contactPhone: (profile.kind ?? "SUPPLIER") === "SUPPLIER" ? null : profile.contactPhone,
      latitude: profile.latitude != null ? Number(profile.latitude) : null,
      longitude: profile.longitude != null ? Number(profile.longitude) : null,
      serviceRadiusKm: profile.serviceRadiusKm != null ? Number(profile.serviceRadiusKm) : null,
      offeredServices: parseStringArray(supplierExt?.offeredServices ?? profile.offeredServices),
      equipmentCapabilities: parseJsonArray<"DRONE" | "COMBINE">(profile.equipmentCapabilities).filter(
        (item): item is "DRONE" | "COMBINE" => item === "DRONE" || item === "COMBINE",
      ),
      name: profile.name,
      media,
      logoPath: media.logoUrl || media.ownerAvatarUrl,
      coverPath: media.coverUrl,
      galleryPaths: media.galleryUrls,
      video: media.video,
      videoPublicId: media.videoPublicId,
      hasVideo: media.hasVideo,
      supplierRoles: parseSupplierRoles(supplierExt?.supplierRoles),
      activityScopes: parseActivityScopes(supplierExt?.activityScopes),
      ...splitActivityScopes(parseActivityScopes(supplierExt?.activityScopes)),
      specialtyProfile: supplierExt?.specialtyProfile ?? null,
      coverageNotes: supplierExt?.coverageNotes ?? profile.coverageNotes,
      cityName: row.cityName,
      provinceName: row.provinceName,
      followersCount,
      isFollowing,
      owner: {
        id: profile.ownerUserId,
        firstName: row.ownerFirstName,
        lastName: row.ownerLastName,
        phone: (profile.kind ?? "SUPPLIER") === "SUPPLIER" ? null : row.ownerPhone,
        avatar: row.ownerAvatar,
        isVerified: row.ownerIsVerified,
      },
      types,
      products: productsMeta?.items ?? [],
      productsCount: productsMeta?.count ?? 0,
      equipmentOfferings,
      equipmentCount: equipmentOfferings.length,
      stats,
      interestTags,
      recentReviews,
      coworkers,
    });
  }

  private async fetchEquipmentOfferingsPreview(businessId: number) {
    const rows = await this.db.instance
      .select({
        id: businessEquipmentOfferings.id,
        equipmentKind: businessEquipmentOfferings.equipmentKind,
        title: businessEquipmentOfferings.title,
        modes: businessEquipmentOfferings.modes,
        priceRate: businessEquipmentOfferings.priceRate,
        pricingBasis: businessEquipmentOfferings.pricingBasis,
        includesOperator: businessEquipmentOfferings.includesOperator,
        isAvailable: businessEquipmentOfferings.isAvailable,
        latitude: businessEquipmentOfferings.latitude,
        longitude: businessEquipmentOfferings.longitude,
        brand: businessEquipmentOfferings.brand,
        model: businessEquipmentOfferings.model,
        images: businessEquipmentOfferings.images,
        cityName: cities.name,
        promotionTier: businessEquipmentOfferings.promotionTier,
        promotionUntil: businessEquipmentOfferings.promotionUntil,
        promotionDiscountPercent: businessEquipmentOfferings.promotionDiscountPercent,
        publishedAt: businessEquipmentOfferings.publishedAt,
      })
      .from(businessEquipmentOfferings)
      .leftJoin(cities, eq(businessEquipmentOfferings.cityId, cities.id))
      .where(
        and(
          eq(businessEquipmentOfferings.businessId, businessId),
          eq(businessEquipmentOfferings.status, "ACTIVE"),
          isNull(businessEquipmentOfferings.deletedAt),
        ),
      )
      .orderBy(
        promotionPinOrder(businessEquipmentOfferings),
        desc(sql`COALESCE(${businessEquipmentOfferings.publishedAt}, ${businessEquipmentOfferings.createdAt})`),
        desc(businessEquipmentOfferings.id),
      )
      .limit(20);

    return rows.map((row) => {
      const images = Array.isArray(row.images) ? row.images : [];
      const first = images[0] as { path?: string; url?: string } | undefined;
      return enrichListingPromotion({
        ...row,
        latitude: Number(row.latitude),
        longitude: Number(row.longitude),
        coverImage: first?.url ?? first?.path ?? null,
      });
    });
  }

  /** Owner products for a business: any published product owned by the business owner. */
  private ownerProductsWhere(businessId: number, ownerUserId?: number) {
    if (ownerUserId != null) {
      return eq(ownerProductRegistrations.userId, ownerUserId);
    }
    return eq(ownerProductRegistrations.businessId, businessId);
  }

  private async fetchReviewStatsByBusinessIds(businessIds: number[]) {
    const map = new Map<number, { reviewsCount: number; averageScore: number | null }>();
    if (!businessIds.length) return map;

    const rows = await this.db.instance
      .select({
        businessId: listingReviews.entityId,
        reviewsCount: count(),
        averageScore: avg(listingReviews.score),
      })
      .from(listingReviews)
      .where(
        and(
          eq(listingReviews.entityType, "BUSINESS"),
          inArray(listingReviews.entityId, businessIds),
          eq(listingReviews.approvalStatus, "APPROVED"),
          isNull(listingReviews.deletedAt),
          isNull(listingReviews.replyToId),
          sql`${listingReviews.score} IS NOT NULL AND ${listingReviews.score} > 0`,
        ),
      )
      .groupBy(listingReviews.entityId);

    for (const row of rows) {
      const averageScoreRaw = row.averageScore != null ? Number(row.averageScore) : null;
      map.set(row.businessId, {
        reviewsCount: Number(row.reviewsCount) || 0,
        averageScore: averageScoreRaw != null && Number.isFinite(averageScoreRaw) ? Math.round(averageScoreRaw * 10) / 10 : null,
      });
    }

    return map;
  }

  /** Aggregated trust signals shown on the public supplier profile. */
  private async fetchTrustStats(businessId: number, ownerUserId?: number) {
    const productScope = this.ownerProductsWhere(businessId, ownerUserId);

    const reviewsQuery = this.db.instance
      .select({
        reviewsCount: count(),
        averageScore: avg(listingReviews.score),
      })
      .from(listingReviews)
      .where(
        and(
          eq(listingReviews.entityType, "BUSINESS"),
          eq(listingReviews.entityId, businessId),
          eq(listingReviews.approvalStatus, "APPROVED"),
          isNull(listingReviews.deletedAt),
          isNull(listingReviews.replyToId),
          sql`${listingReviews.score} IS NOT NULL AND ${listingReviews.score} > 0`,
        ),
      );

    const ordersQuery = this.db.instance
      .select({ completedOrders: count() })
      .from(marketplaceOrders)
      .where(and(eq(marketplaceOrders.businessId, businessId), inArray(marketplaceOrders.status, ["CONFIRMED", "COMPLETED"])));

    const viewsQuery = this.db.instance
      .select({ totalViews: sql<number>`COALESCE(SUM(${ownerProductRegistrations.viewCount}), 0)` })
      .from(ownerProductRegistrations)
      .where(
        and(
          productScope,
          eq(ownerProductRegistrations.status, "ACTIVE"),
          eq(ownerProductRegistrations.approvalStatus, "APPROVED"),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      );

    const [[reviewRow], [orderRow], [viewsRow]] = await Promise.all([reviewsQuery, ordersQuery, viewsQuery]);

    const averageScoreRaw = reviewRow?.averageScore != null ? Number(reviewRow.averageScore) : null;

    return {
      reviewsCount: reviewRow?.reviewsCount ?? 0,
      averageScore: averageScoreRaw != null && Number.isFinite(averageScoreRaw) ? Math.round(averageScoreRaw * 10) / 10 : null,
      completedOrders: orderRow?.completedOrders ?? 0,
      totalViews: Number(viewsRow?.totalViews ?? 0),
    };
  }

  /** Supply-interest tags from supplier extension, falling back to the source application. */
  private async fetchInterestTags(sourceApplicationId: number | null, businessId?: number) {
    if (businessId) {
      const [ext] = await this.db.instance
        .select({ interestTags: businessSupplierProfiles.interestTags })
        .from(businessSupplierProfiles)
        .where(eq(businessSupplierProfiles.businessId, businessId))
        .limit(1);
      const fromExt = parseStringArray(ext?.interestTags);
      if (fromExt.length > 0) return fromExt;
    }

    if (!sourceApplicationId) return [] as string[];

    const [row] = await this.db.instance
      .select({ interestTags: supplierApplications.interestTags })
      .from(supplierApplications)
      .where(eq(supplierApplications.id, sourceApplicationId))
      .limit(1);

    return parseStringArray(row?.interestTags);
  }

  /** Latest approved business reviews. */
  private async fetchRecentProductReviews(businessId: number, limit = 3) {
    const rows = await this.db.instance
      .select({
        id: listingReviews.id,
        score: listingReviews.score,
        body: listingReviews.body,
        createdAt: listingReviews.createdAt,
        reviewerFirstName: users.firstName,
        reviewerLastName: users.lastName,
      })
      .from(listingReviews)
      .innerJoin(users, eq(users.id, listingReviews.userId))
      .where(
        and(
          eq(listingReviews.entityType, "BUSINESS"),
          eq(listingReviews.entityId, businessId),
          eq(listingReviews.approvalStatus, "APPROVED"),
          isNull(listingReviews.deletedAt),
          isNull(listingReviews.replyToId),
          isNull(users.deletedAt),
        ),
      )
      .orderBy(desc(listingReviews.createdAt))
      .limit(limit);

    return rows.map((row) => ({
      id: row.id,
      score: row.score,
      body: row.body,
      createdAt: row.createdAt,
      productId: null,
      productTitle: null,
      reviewerName: `${row.reviewerFirstName ?? ""} ${row.reviewerLastName ?? ""}`.trim() || "کاربر میدان",
    }));
  }

  async getActiveSupplierBusinessForOwner(userId: number, businessId?: number, tx: DbOrTx = this.db.instance) {
    const rows = await this.listActiveSupplierBusinessesForOwner(userId, tx);
    if (businessId != null) {
      return rows.find((row) => row.id === businessId) ?? null;
    }
    return rows[0] ?? null;
  }

  async listActiveSupplierBusinessesForOwner(userId: number, tx: DbOrTx = this.db.instance) {
    const rows = await tx
      .select({ profile: businessProfiles })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.ownerUserId, userId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(businessProfiles.kind, "SUPPLIER"),
        ),
      )
      .orderBy(asc(businessProfiles.createdAt));

    return rows.map((row) => row.profile);
  }

  /** Distinct owner user IDs of ACTIVE product-supplier businesses (for open-bid fanout). */
  async listActiveSupplierOwnerUserIds(
    excludeUserId?: number,
    options?: { supplierRoles?: string[] | null },
    tx: DbOrTx = this.db.instance,
  ) {
    const roles = parseStringArray(options?.supplierRoles);
    const roleMatch =
      roles.length === 0
        ? undefined
        : or(
            ...roles.map(
              (role) =>
                sql`JSON_CONTAINS(COALESCE(${businessSupplierProfiles.supplierRoles}, JSON_ARRAY()), ${JSON.stringify(role)})`,
            ),
          );

    const rows = await tx
      .selectDistinct({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .innerJoin(businessSupplierProfiles, eq(businessSupplierProfiles.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(businessProfiles.kind, "SUPPLIER"),
          excludeUserId != null ? ne(businessProfiles.ownerUserId, excludeUserId) : undefined,
          roleMatch,
        ),
      );

    return rows.map((row) => row.ownerUserId);
  }

  async getActiveEquipmentBusinessForOwner(
    userId: number,
    businessId?: number,
    equipmentKind?: "DRONE" | "COMBINE",
    tx: DbOrTx = this.db.instance,
  ) {
    const rows = await this.listActiveEquipmentBusinessesForOwner(userId, equipmentKind, tx);
    if (businessId != null) {
      return rows.find((row) => row.id === businessId) ?? null;
    }
    return rows[0] ?? null;
  }

  /** ACTIVE drone/combine businesses owned by the user (optionally filtered by kind). */
  async listActiveEquipmentBusinessesForOwner(
    userId: number,
    equipmentKind?: "DRONE" | "COMBINE",
    tx: DbOrTx = this.db.instance,
  ) {
    const kindFilter = equipmentKind
      ? or(
          eq(businessProfiles.kind, equipmentKind),
          sql`JSON_CONTAINS(COALESCE(${businessProfiles.equipmentCapabilities}, JSON_ARRAY()), ${`"${equipmentKind}"`})`,
        )
      : inArray(businessProfiles.kind, ["DRONE", "COMBINE"]);

    const rows = await tx
      .select({ profile: businessProfiles })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.ownerUserId, userId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          kindFilter,
        ),
      )
      .orderBy(asc(businessProfiles.createdAt));

    return rows.map((row) => row.profile);
  }

  /** Distinct owners of ACTIVE drone/combine businesses for open-bid fanout. */
  async listActiveEquipmentOwnerUserIds(
    equipmentKind: "DRONE" | "COMBINE",
    excludeUserId?: number,
    tx: DbOrTx = this.db.instance,
  ) {
    const rows = await tx
      .selectDistinct({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          or(
            eq(businessProfiles.kind, equipmentKind),
            sql`JSON_CONTAINS(COALESCE(${businessProfiles.equipmentCapabilities}, JSON_ARRAY()), ${`"${equipmentKind}"`})`,
            exists(
              tx
                .select({ one: sql`1` })
                .from(businessEquipmentOfferings)
                .where(
                  and(
                    eq(businessEquipmentOfferings.businessId, businessProfiles.id),
                    eq(businessEquipmentOfferings.equipmentKind, equipmentKind),
                    eq(businessEquipmentOfferings.status, "ACTIVE"),
                    isNull(businessEquipmentOfferings.deletedAt),
                  ),
                ),
            ),
          ),
          excludeUserId != null ? ne(businessProfiles.ownerUserId, excludeUserId) : undefined,
        ),
      );

    return rows.map((row) => row.ownerUserId);
  }

  private async countBusinessProducts(businessId: number, includePending = false, kind?: string) {
    if (kind === "SUPPLIER" || kind == null) {
      const [{ productCount }] = await this.db.instance
        .select({ productCount: count() })
        .from(supplierProducts)
        .where(
          and(
            eq(supplierProducts.businessId, businessId),
            isNull(supplierProducts.deletedAt),
            includePending ? undefined : eq(supplierProducts.status, "ACTIVE"),
          ),
        );

      if (kind === "SUPPLIER" || productCount > 0) {
        return productCount;
      }
    }

    const [{ productCount }] = await this.db.instance
      .select({ productCount: count() })
      .from(ownerProductRegistrations)
      .where(
        and(
          eq(ownerProductRegistrations.businessId, businessId),
          isNull(ownerProductRegistrations.deletedAt),
          includePending
            ? undefined
            : and(
                eq(ownerProductRegistrations.status, "ACTIVE"),
                eq(ownerProductRegistrations.approvalStatus, "APPROVED"),
              ),
        ),
      );

    return productCount;
  }

  private async fetchOwnedProducts(businessId: number, kind?: string) {
    if (kind === "SUPPLIER") {
      return this.fetchOwnedSupplierCatalog(businessId);
    }

    const rows = await this.db.instance
      .select({
        id: ownerProductRegistrations.id,
        title: ownerProductRegistrations.title,
        price: ownerProductRegistrations.price,
        isNegotiable: ownerProductRegistrations.isNegotiable,
        status: ownerProductRegistrations.status,
        approvalStatus: ownerProductRegistrations.approvalStatus,
        cityName: cities.name,
        createdAt: ownerProductRegistrations.createdAt,
      })
      .from(ownerProductRegistrations)
      .leftJoin(cities, eq(ownerProductRegistrations.cityId, cities.id))
      .where(and(eq(ownerProductRegistrations.businessId, businessId), isNull(ownerProductRegistrations.deletedAt)))
      .orderBy(desc(ownerProductRegistrations.createdAt))
      .limit(50);

    const covers = await fetchOwnerProductCoverMap(
      this.db.instance,
      rows.map((row) => row.id),
    );

    return rows.map((row) => ({
      id: row.id,
      title: row.title ?? "بدون عنوان",
      price: row.price,
      isNegotiable: Boolean(row.isNegotiable),
      status: row.status,
      approvalStatus: row.approvalStatus,
      cityName: row.cityName,
      coverImage: covers.get(row.id)?.filePath ?? null,
      createdAt: row.createdAt,
      kind: "OWNER_PRODUCT" as const,
      priceOnRequest: false as const,
    }));
  }

  private async fetchOwnedSupplierCatalog(businessId: number) {
    const rows = await this.db.instance
      .select({
        id: supplierProducts.id,
        title: supplierProducts.title,
        unit: supplierProducts.unit,
        basePrice: supplierProducts.basePrice,
        priceUnit: supplierProducts.priceUnit,
        minOrderQty: supplierProducts.minOrderQty,
        minOrderUnit: supplierProducts.minOrderUnit,
        capacityAmount: supplierProducts.capacityAmount,
        capacityUnit: supplierProducts.capacityUnit,
        capacityPeriod: supplierProducts.capacityPeriod,
        status: supplierProducts.status,
        createdAt: supplierProducts.createdAt,
      })
      .from(supplierProducts)
      .where(and(eq(supplierProducts.businessId, businessId), isNull(supplierProducts.deletedAt)))
      .orderBy(desc(supplierProducts.updatedAt))
      .limit(50);

    const covers = await this.fetchSupplierProductCoverMap(rows.map((row) => row.id));

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      price: row.basePrice,
      isNegotiable: true,
      status: row.status,
      approvalStatus: "APPROVED" as const,
      cityName: null as string | null,
      coverImage: covers.get(row.id) ?? null,
      createdAt: row.createdAt,
      unit: row.priceUnit ?? row.unit,
      priceUnit: row.priceUnit ?? row.unit,
      basePrice: row.basePrice,
      minOrderQty: row.minOrderQty,
      minOrderUnit: row.minOrderUnit ?? row.unit,
      capacityAmount: row.capacityAmount,
      capacityUnit: row.capacityUnit,
      capacityPeriod: row.capacityPeriod,
      kind: "SUPPLIER_CATALOG" as const,
      priceOnRequest: true as const,
    }));
  }

  private async fetchSupplierProductCoverMap(productIds: number[]) {
    const map = new Map<number, string | null>();
    if (!productIds.length) return map;

    const rows = await this.db.instance
      .select({
        supplierProductId: supplierProductMedia.supplierProductId,
        filePath: supplierProductMedia.filePath,
        sortOrder: supplierProductMedia.sortOrder,
      })
      .from(supplierProductMedia)
      .where(
        and(inArray(supplierProductMedia.supplierProductId, productIds), isNull(supplierProductMedia.deletedAt)),
      )
      .orderBy(asc(supplierProductMedia.sortOrder), asc(supplierProductMedia.id));

    for (const row of rows) {
      if (!map.has(row.supplierProductId)) {
        map.set(row.supplierProductId, toPublicStoragePath(row.filePath) ?? row.filePath);
      }
    }

    return map;
  }

  private async fetchLocationNames(provinceId: number | null, cityId: number | null) {
    const [[city], [province]] = await Promise.all([
      cityId
        ? this.db.instance.select({ name: cities.name }).from(cities).where(eq(cities.id, cityId)).limit(1)
        : Promise.resolve([] as Array<{ name: string }>),
      provinceId
        ? this.db.instance.select({ name: provinces.name }).from(provinces).where(eq(provinces.id, provinceId)).limit(1)
        : Promise.resolve([] as Array<{ name: string }>),
    ]);

    return {
      cityName: city?.name ?? null,
      provinceName: province?.name ?? null,
    };
  }

  private async fetchProductsPreview(businesses: Array<{ id: number; ownerUserId: number }>, itemsLimit = 4) {
    const map = new Map<
      number,
      {
        count: number;
        items: Array<{
          id: number;
          title: string;
          price: string | null;
          isNegotiable?: boolean;
          coverImage?: string | null;
          cityName?: string | null;
          kind?: "SUPPLIER_CATALOG" | "OWNER_PRODUCT";
          priceOnRequest?: boolean;
          unit?: string | null;
          basePrice?: string | null;
          minOrderQty?: string | null;
          capacityAmount?: string | null;
          capacityUnit?: string | null;
          capacityPeriod?: string | null;
        }>;
      }
    >();

    if (!businesses.length) return map;

    const businessIds = businesses.map((business) => business.id);
    const catalogRows = await this.db.instance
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
        capacityPeriod: supplierProducts.capacityPeriod,
      })
      .from(supplierProducts)
      .where(
        and(
          inArray(supplierProducts.businessId, businessIds),
          eq(supplierProducts.status, "ACTIVE"),
          isNull(supplierProducts.deletedAt),
        ),
      )
      .orderBy(desc(supplierProducts.publishedAt), desc(supplierProducts.id));

    const covers = await this.fetchSupplierProductCoverMap(catalogRows.map((row) => row.id));

    for (const row of catalogRows) {
      const entry = map.get(row.businessId) ?? { count: 0, items: [] };
      entry.count += 1;
      if (entry.items.length < itemsLimit) {
        entry.items.push({
          id: row.id,
          title: row.title,
          price: row.basePrice,
          isNegotiable: true,
          coverImage: covers.get(row.id) ?? null,
          cityName: null,
          kind: "SUPPLIER_CATALOG",
          priceOnRequest: true,
          unit: row.priceUnit ?? row.unit,
          priceUnit: row.priceUnit ?? row.unit,
          basePrice: row.basePrice,
          minOrderQty: row.minOrderQty,
          minOrderUnit: row.minOrderUnit ?? row.unit,
          capacityAmount: row.capacityAmount,
          capacityUnit: row.capacityUnit,
          capacityPeriod: row.capacityPeriod,
        });
      }
      map.set(row.businessId, entry);
    }

    // Supplier directory must not fall back to priced owner harvest products.
    // Catalog items live in supplier_products only.
    return map;
  }

  private async findOwnedProfileById(
    userId: number,
    businessId: number,
    opts: { required: true },
  ): Promise<typeof businessProfiles.$inferSelect>;
  private async findOwnedProfileById(
    userId: number,
    businessId: number,
    opts: { required: false },
  ): Promise<typeof businessProfiles.$inferSelect | null>;
  private async findOwnedProfileById(userId: number, businessId: number, opts: { required: boolean }) {
    const [row] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(
        and(eq(businessProfiles.id, businessId), eq(businessProfiles.ownerUserId, userId), isNull(businessProfiles.deletedAt)),
      )
      .limit(1);

    if (!row) {
      if (opts.required) throw new AppError("پروفایل کسب‌وکار یافت نشد.", 404);
      return null;
    }
    return row;
  }

  private async fetchBusinessVideos(businessIds: number[]) {
    return videoServiceInstance.getForEntities("BUSINESS", businessIds);
  }

  private async fetchSupplierExtension(businessId: number) {
    const [row] = await this.db.instance
      .select()
      .from(businessSupplierProfiles)
      .where(eq(businessSupplierProfiles.businessId, businessId))
      .limit(1);
    return row ?? null;
  }

  private computeProfileCompletion(input: {
    profile: typeof businessProfiles.$inferSelect;
    supplierExt: typeof businessSupplierProfiles.$inferSelect | null;
    productCount: number;
  }) {
    const checks = [
      Boolean(input.profile.description?.trim()),
      Boolean(input.profile.logoPath),
      Boolean(input.profile.contactPhone),
      Boolean(input.profile.instagramUrl || input.profile.telegramUrl || input.profile.websiteUrl),
      Boolean(input.supplierExt?.specialtyProfile),
      Boolean(input.supplierExt?.specialtyCompletedAt),
      input.productCount > 0,
      Boolean(input.supplierExt?.coverageNotes || input.profile.coverageNotes),
    ];
    const done = checks.filter(Boolean).length;
    return Math.round((done / checks.length) * 100);
  }

  private async fetchBusinessTypes(businessId: number) {
    return this.db.instance
      .select({
        id: businessTypes.id,
        slug: businessTypes.slug,
        name: businessTypes.name,
      })
      .from(businessTypeMembers)
      .innerJoin(businessTypes, eq(businessTypeMembers.typeId, businessTypes.id))
      .where(eq(businessTypeMembers.businessId, businessId));
  }

  async listBusinessReviews(businessId: number) {
    const rows = await this.db.instance
      .select({
        id: listingReviews.id,
        score: listingReviews.score,
        body: listingReviews.body,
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
          eq(listingReviews.entityType, "BUSINESS"),
          eq(listingReviews.entityId, businessId),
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
      createdAt: row.createdAt,
      user: {
        id: row.userId,
        firstName: row.firstName,
        lastName: row.lastName,
        phone: row.phone,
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
      summary: { total: reviews.length, averageScore, distribution },
    };
  }

  async createBusinessReview(userId: number, businessId: number, data: CreateBusinessReviewSchemaType) {
    const [business] = await this.db.instance
      .select({ id: businessProfiles.id, ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), eq(businessProfiles.status, "ACTIVE"), isNull(businessProfiles.deletedAt)))
      .limit(1);

    if (!business) throw new AppError("کسب‌وکار یافت نشد.", 404);
    if (business.ownerUserId === userId) throw new AppError("نمی‌توانید برای کسب‌وکار خود نظر ثبت کنید.", 403);

    const reviewBody = data.body?.trim() || (data.score ? "امتیاز بدون توضیحات" : "");

    const [inserted] = await this.db.instance
      .insert(listingReviews)
      .values({
        entityType: "BUSINESS",
        entityId: businessId,
        userId,
        score: data.score ?? null,
        body: reviewBody,
        replyToId: null,
        approvalStatus: "PENDING",
      })
      .$returningId();

    const [row] = await this.db.instance
      .select({
        id: listingReviews.id,
        score: listingReviews.score,
        body: listingReviews.body,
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

    if (!row) throw new AppError("خطا در ثبت نظر.", 500);

    return {
      id: row.id,
      score: row.score,
      body: row.body,
      approvalStatus: row.approvalStatus,
      createdAt: row.createdAt,
      user: {
        id: row.userId,
        firstName: row.firstName,
        lastName: row.lastName,
        phone: row.phone,
      },
    };
  }
}

export const businessServiceInstance = new BusinessService(dbServiceInstance);
