import { and, count, desc, eq, gte, isNull, sql } from "drizzle-orm";

import { cities, serviceOfferings, serviceProfiles } from "@/config";
import { ErrorDefinitions, parseStringArray } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import {
  persianFoldedLikePattern,
  persianLike,
  sqlFoldPersianColumn,
} from "@/common/utils/persian-search.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance } from "@modules/location";
import {
  SERVICE_CATEGORIES,
  type ServiceCategory,
} from "@/config/schema/enums";
import {
  SERVICE_CATEGORY_REGISTRY,
  getServiceCategoryConfig,
} from "@/config/schema/service-category.registry";
import type { PublicServiceProviderQuerySchemaType } from "@modules/service-providers/service.dto";
import { toPublicMediaUrl } from "@modules/service-providers/service.utils";
import {
  normalizeGalleryPaths,
  toPublicUrl,
  toStoredPublicPath,
} from "@modules/business/business-child-media.utils";
import { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";
import { serviceDiscoveryScore } from "@modules/service-providers/service-discovery-rank";
import { videoServiceInstance } from "@modules/video";
import { greenhouseLedgerServiceInstance } from "@modules/service-providers/greenhouse.service";
import { readGreenhouseSpecialty } from "@modules/service-providers/greenhouse.rules";

export class ServiceDirectoryService {
  constructor(private readonly db: DBService) {}

  listCategories() {
    return SERVICE_CATEGORIES.map((id) => {
      const config = SERVICE_CATEGORY_REGISTRY[id];
      return {
        ...config,
        liveMapBadge: config.locationPolicy === "LIVE",
      };
    });
  }

  getCategory(categoryParam: string) {
    const trimmed = categoryParam.trim();
    if ((SERVICE_CATEGORIES as readonly string[]).includes(trimmed.toUpperCase())) {
      return getServiceCategoryConfig(trimmed.toUpperCase() as ServiceCategory);
    }
    const found = Object.values(SERVICE_CATEGORY_REGISTRY).find((c) => c.slug === trimmed.toLowerCase());
    if (!found) throw new AppError("دسته خدمات یافت نشد.", 404);
    return found;
  }

  async listProviders(query: PublicServiceProviderQuerySchemaType) {
    const { page, limit, category, cityId, provinceId, search, sort } = query;
    const needle = search?.trim();
    const nameMatch = needle ? persianLike(serviceProfiles.name, needle) : undefined;
    const ghPattern = needle ? persianFoldedLikePattern(needle) : undefined;
    const greenhouseSearch =
      needle && category === "GREENHOUSE" && ghPattern
        ? sql`(
            ${persianLike(serviceProfiles.name, needle)}
            OR ${persianLike(serviceProfiles.description, needle)}
            OR ${persianLike(sql`CAST(${serviceProfiles.specialtyPayload} AS CHAR)`, needle)}
            OR EXISTS (
              SELECT 1 FROM greenhouse_inventory_items gi
              WHERE gi.service_profile_id = ${serviceProfiles.id}
                AND gi.deleted_at IS NULL
                AND gi.visibility = 'PUBLIC'
                AND gi.listing_status = 'ACTIVE'
                AND (gi.quantity - gi.reserved_quantity) > 0
                AND (${sqlFoldPersianColumn(sql`gi.crop`)} LIKE ${ghPattern}
                  OR ${sqlFoldPersianColumn(sql`IFNULL(gi.variety, '')`)} LIKE ${ghPattern})
            )
            OR EXISTS (
              SELECT 1 FROM greenhouse_capacity_pools gp
              WHERE gp.service_profile_id = ${serviceProfiles.id}
                AND gp.deleted_at IS NULL
                AND gp.visibility = 'PUBLIC'
                AND gp.status = 'OPEN'
                AND (gp.total_amount - gp.reserved_amount) > 0
                AND ${sqlFoldPersianColumn(sql`IFNULL(gp.crop, '')`)} LIKE ${ghPattern}
            )
          )`
        : nameMatch;
    const greenhouseFilters =
      category === "GREENHOUSE"
        ? and(
            query.crop
              ? sql`(
                  ${persianLike(sql`CAST(${serviceProfiles.specialtyPayload} AS CHAR)`, query.crop)}
                  OR EXISTS (
                    SELECT 1 FROM greenhouse_inventory_items gi
                    WHERE gi.service_profile_id = ${serviceProfiles.id}
                      AND gi.deleted_at IS NULL AND gi.visibility = 'PUBLIC'
                      AND ${sqlFoldPersianColumn(sql`gi.crop`)} LIKE ${persianFoldedLikePattern(query.crop)}
                  )
                  OR EXISTS (
                    SELECT 1 FROM greenhouse_capacity_pools gp
                    WHERE gp.service_profile_id = ${serviceProfiles.id}
                      AND gp.deleted_at IS NULL AND gp.visibility = 'PUBLIC'
                      AND ${sqlFoldPersianColumn(sql`gp.crop`)} LIKE ${persianFoldedLikePattern(query.crop)}
                  )
                )`
              : undefined,
            query.plantKind
              ? sql`EXISTS (
                  SELECT 1 FROM greenhouse_inventory_items gi
                  WHERE gi.service_profile_id = ${serviceProfiles.id}
                    AND gi.deleted_at IS NULL AND gi.plant_kind = ${query.plantKind}
                )`
              : undefined,
            query.growingSystem
              ? persianLike(sql`CAST(${serviceProfiles.specialtyPayload} AS CHAR)`, query.growingSystem)
              : undefined,
            query.hasStock
              ? sql`EXISTS (
                  SELECT 1 FROM greenhouse_inventory_items gi
                  WHERE gi.service_profile_id = ${serviceProfiles.id}
                    AND gi.deleted_at IS NULL AND gi.visibility = 'PUBLIC'
                    AND gi.listing_status = 'ACTIVE'
                    AND (gi.quantity - gi.reserved_quantity) > 0
                )`
              : undefined,
            query.hasCapacity
              ? sql`EXISTS (
                  SELECT 1 FROM greenhouse_capacity_pools gp
                  WHERE gp.service_profile_id = ${serviceProfiles.id}
                    AND gp.deleted_at IS NULL AND gp.visibility = 'PUBLIC'
                    AND gp.status = 'OPEN'
                    AND (gp.total_amount - gp.reserved_amount) > 0
                )`
              : undefined,
            query.intent === "BUY_INVENTORY"
              ? sql`(CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%offersNurseryStock":true%' OR CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%offersNurseryStock": true%')`
              : undefined,
            query.intent === "RESERVE_CAPACITY"
              ? sql`(CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%offersProductionCapacity":true%' OR CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%offersProductionCapacity": true%')`
              : undefined,
            query.intent === "RENT_SPACE"
              ? sql`(CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%offersSpaceRental":true%' OR CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%offersSpaceRental": true%')`
              : undefined,
            query.supplyMode
              ? sql`EXISTS (
                  SELECT 1 FROM greenhouse_inventory_items gi
                  WHERE gi.service_profile_id = ${serviceProfiles.id}
                    AND gi.deleted_at IS NULL AND gi.visibility = 'PUBLIC'
                    AND gi.listing_status = 'ACTIVE'
                    AND gi.supply_mode = ${query.supplyMode}
                    AND (gi.quantity - gi.reserved_quantity) > 0
                )`
              : undefined,
          )
        : undefined;
    const labFilters =
      category === "LAB"
        ? and(
            query.verified ? gte(serviceProfiles.trustLevel, 2) : undefined,
            query.labTest === "SOIL"
              ? sql`CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%"SOIL"%'`
              : undefined,
            query.labTest === "WATER"
              ? sql`CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%"WATER"%'`
              : undefined,
            query.labTest === "NUTRIENT"
              ? sql`(CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%"LEAF"%' OR CAST(${serviceProfiles.specialtyPayload} AS CHAR) LIKE '%"FERTILIZER"%')`
              : undefined,
          )
        : undefined;

    // ACTIVE is set only after admin approval. Trust is a badge, not the list gate.
    const where = and(
      eq(serviceProfiles.status, "ACTIVE"),
      isNull(serviceProfiles.deletedAt),
      cityId ? eq(serviceProfiles.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      greenhouseSearch,
      category
        ? sql`CAST(${serviceProfiles.categories} AS CHAR) LIKE ${`%${category}%`}`
        : undefined,
      greenhouseFilters,
      labFilters,
    );

    // Hard lanes: paid/featured (3+) → verified (2) → unverified (1), then
    // activity algorithm (or explicit sort) inside each lane.
    const trustLane = desc(serviceProfiles.trustLevel);
    const orderBy =
      sort === "experience"
        ? [trustLane, desc(serviceProfiles.yearsOfExperience), desc(serviceProfiles.id)]
        : sort === "newest"
          ? [trustLane, desc(serviceProfiles.publishedAt), desc(serviceProfiles.id)]
          : [trustLane, desc(serviceDiscoveryScore()), desc(serviceProfiles.id)];

    const base = this.db.instance
      .select({
        id: serviceProfiles.id,
        slug: serviceProfiles.slug,
        name: serviceProfiles.name,
        description: serviceProfiles.description,
        logoPath: serviceProfiles.logoPath,
        coverPath: serviceProfiles.coverPath,
        cityId: serviceProfiles.cityId,
        categories: serviceProfiles.categories,
        yearsOfExperience: serviceProfiles.yearsOfExperience,
        interestTags: serviceProfiles.interestTags,
        publishedAt: serviceProfiles.publishedAt,
        presenceSharingEnabled: serviceProfiles.presenceSharingEnabled,
        trustLevel: serviceProfiles.trustLevel,
      })
      .from(serviceProfiles)
      .leftJoin(cities, eq(cities.id, serviceProfiles.cityId));

    const [rows, [{ total }]] = await Promise.all([
      base.where(where).orderBy(...orderBy).limit(limit).offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(serviceProfiles)
        .leftJoin(cities, eq(cities.id, serviceProfiles.cityId))
        .where(where),
    ]);

    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      rows.map((r) => r.cityId).filter((id): id is number => id != null),
    );
    const greenhouseSummaries =
      category === "GREENHOUSE"
        ? await greenhouseLedgerServiceInstance.summariesForProfiles(
            rows.map((row) => row.id),
            { search: needle },
          )
        : null;

    return {
      data: rows.map((row) => {
        const location = row.cityId != null ? labels.get(row.cityId) : undefined;
        const logoPath = toStoredPublicPath(row.logoPath);
        const categories = parseStringArray(row.categories) as ServiceCategory[];
        const greenhouseCard = greenhouseSummaries?.get(row.id) ?? null;
        return {
          id: row.id,
          slug: row.slug,
          name: row.name,
          description: row.description,
          logoPath,
          logoUrl: toPublicMediaUrl(logoPath),
          coverUrl: toPublicMediaUrl(row.coverPath),
          categories,
          categoryMeta: categories.map((id) => getServiceCategoryConfig(id)),
          yearsOfExperience: row.yearsOfExperience,
          interestTags: parseStringArray(row.interestTags),
          publishedAt: row.publishedAt,
          presenceSharingEnabled: row.presenceSharingEnabled,
          trustLevel: row.trustLevel,
          cityId: row.cityId,
          cityName: location?.cityName ?? null,
          provinceName: location?.provinceName ?? null,
          locationLabel: location?.label ?? null,
          kind: "SERVICE" as const,
          greenhouseCard,
          matchedListingTitles: greenhouseCard?.matchedTitles ?? [],
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getProviderBySlug(slug: string) {
    const asId = Number(slug);
    const byId = Number.isInteger(asId) && asId > 0;
    const [profile] = await this.db.instance
      .select()
      .from(serviceProfiles)
      .where(
        and(
          byId ? eq(serviceProfiles.id, asId) : eq(serviceProfiles.slug, slug),
          eq(serviceProfiles.status, "ACTIVE"),
          isNull(serviceProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!profile) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      profile.cityId != null ? [profile.cityId] : [],
    );
    const location = profile.cityId != null ? labels.get(profile.cityId) : undefined;
    const categories = parseStringArray(profile.categories) as ServiceCategory[];
    const logoPath = toStoredPublicPath(profile.logoPath);
    const coverPath = toStoredPublicPath(profile.coverPath);
    const galleryPaths = normalizeGalleryPaths(profile.galleryPaths);
    const video = await videoServiceInstance.getOptionalByPublicId(profile.videoPublicId);
    const specialtyPayload =
      profile.specialtyPayload && typeof profile.specialtyPayload === "object"
        ? (profile.specialtyPayload as Record<string, unknown>)
        : {};

    const offerings = await this.db.instance
      .select()
      .from(serviceOfferings)
      .where(
        and(
          eq(serviceOfferings.serviceProfileId, profile.id),
          eq(serviceOfferings.status, "ACTIVE"),
          isNull(serviceOfferings.deletedAt),
          sql`${serviceOfferings.publishedAt} IS NOT NULL`,
        ),
      )
      .orderBy(desc(serviceOfferings.publishedAt))
      .limit(40);

    // Phase 1: public profile does not expose provider calendar / free windows.
    return {
      id: profile.id,
      serviceProfileId: profile.id,
      slug: profile.slug,
      kind: "SERVICE" as const,
      name: profile.name,
      displayName: profile.name,
      description: profile.description,
      trustLevel: profile.trustLevel,
      logoPath,
      coverPath,
      logoUrl: toPublicMediaUrl(logoPath) ?? toPublicUrl(logoPath),
      coverUrl: toPublicMediaUrl(coverPath) ?? toPublicUrl(coverPath),
      galleryPaths,
      videoPublicId: profile.videoPublicId ?? null,
      media: {
        logoUrl: toPublicUrl(logoPath),
        coverUrl: toPublicUrl(coverPath),
        gallery: galleryPaths.map((path) => ({ path, url: toPublicUrl(path)! })),
        galleryUrls: galleryPaths.map((path) => toPublicUrl(path)!),
        videoPublicId: video?.publicId ?? null,
        video,
      },
      categories,
      categoryMeta: categories.map((id) => getServiceCategoryConfig(id)),
      specialtyPayload,
      coverageProvinceIds: Array.isArray(profile.coverageProvinceIds) ? profile.coverageProvinceIds : [],
      coverageNationwide: profile.coverageNationwide,
      coverageNotes: profile.coverageNotes,
      defaultServiceRadiusKm: profile.defaultServiceRadiusKm,
      presenceSharingEnabled: profile.presenceSharingEnabled,
      yearsOfExperience: profile.yearsOfExperience,
      interestTags: parseStringArray(profile.interestTags),
      contactPhone: profile.contactPhone,
      whatsappPhone: profile.whatsappPhone,
      websiteUrl: profile.websiteUrl,
      instagramUrl: profile.instagramUrl,
      telegramUrl: profile.telegramUrl,
      provinceId: profile.provinceId,
      cityId: profile.cityId,
      latitude: profile.latitude,
      longitude: profile.longitude,
      address: profile.address,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      locationLabel: location?.label ?? null,
      publishedAt: profile.publishedAt,
      freeWindows: [],
      outages: [],
      activeOutage: null,
      offerings: await Promise.all(
        offerings.map((o) => serviceOfferingServiceInstance.serialize(o, { includeMedia: true })),
      ),
      greenhouse:
        categories.includes("GREENHOUSE")
          ? await greenhouseLedgerServiceInstance.publicForProfile(profile.id)
          : null,
      greenhouseSpecialty: categories.includes("GREENHOUSE")
        ? readGreenhouseSpecialty(specialtyPayload)
        : null,
    };
  }
}

export const serviceDirectoryServiceInstance = new ServiceDirectoryService(dbServiceInstance);
