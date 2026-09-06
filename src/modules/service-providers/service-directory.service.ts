import { and, count, desc, eq, isNull, like, sql } from "drizzle-orm";

import { businessProfiles, cities, serviceBusinessProfiles, serviceOfferings } from "@/config";
import { ErrorDefinitions, parseStringArray } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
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
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";
import { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";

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

    const where = and(
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      eq(serviceBusinessProfiles.status, "ACTIVE"),
      cityId ? eq(serviceBusinessProfiles.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      needle ? like(serviceBusinessProfiles.name, `%${needle}%`) : undefined,
      category
        ? sql`CAST(${serviceBusinessProfiles.categories} AS CHAR) LIKE ${`%${category}%`}`
        : undefined,
    );

    const orderBy =
      sort === "experience"
        ? [desc(serviceBusinessProfiles.yearsOfExperience), desc(businessProfiles.id)]
        : sort === "rating"
          ? [desc(businessProfiles.trustLevel), desc(businessProfiles.trustScore), desc(businessProfiles.id)]
          : sort === "newest"
            ? [desc(businessProfiles.publishedAt), desc(businessProfiles.id)]
            : [desc(businessProfiles.publishedAt), desc(businessProfiles.id)];

    const base = this.db.instance
      .select({
        id: businessProfiles.id,
        slug: businessProfiles.slug,
        name: serviceBusinessProfiles.name,
        description: serviceBusinessProfiles.description,
        logoPath: serviceBusinessProfiles.logoPath,
        coverPath: serviceBusinessProfiles.coverPath,
        cityId: serviceBusinessProfiles.cityId,
        categories: serviceBusinessProfiles.categories,
        yearsOfExperience: serviceBusinessProfiles.yearsOfExperience,
        interestTags: serviceBusinessProfiles.interestTags,
        trustLevel: businessProfiles.trustLevel,
        trustScore: businessProfiles.trustScore,
        publishedAt: businessProfiles.publishedAt,
        presenceSharingEnabled: serviceBusinessProfiles.presenceSharingEnabled,
      })
      .from(businessProfiles)
      .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, businessProfiles.id))
      .leftJoin(cities, eq(cities.id, serviceBusinessProfiles.cityId));

    const [rows, [{ total }]] = await Promise.all([
      base.where(where).orderBy(...orderBy).limit(limit).offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(businessProfiles)
        .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(cities, eq(cities.id, serviceBusinessProfiles.cityId))
        .where(where),
    ]);

    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      rows.map((r) => r.cityId).filter((id): id is number => id != null),
    );

    return {
      data: rows.map((row) => {
        const location = row.cityId != null ? labels.get(row.cityId) : undefined;
        const logoPath = toStoredPublicPath(row.logoPath);
        const categories = parseStringArray(row.categories) as ServiceCategory[];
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
          trustLevel: row.trustLevel,
          trustScore: row.trustScore,
          publishedAt: row.publishedAt,
          presenceSharingEnabled: row.presenceSharingEnabled,
          cityId: row.cityId,
          cityName: location?.cityName ?? null,
          provinceName: location?.provinceName ?? null,
          locationLabel: location?.label ?? null,
          kind: "SERVICE" as const,
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getProviderBySlug(slug: string) {
    const [row] = await this.db.instance
      .select({
        parent: businessProfiles,
        child: serviceBusinessProfiles,
      })
      .from(businessProfiles)
      .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessProfiles.slug, slug),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(serviceBusinessProfiles.status, "ACTIVE"),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      row.child.cityId != null ? [row.child.cityId] : [],
    );
    const location = row.child.cityId != null ? labels.get(row.child.cityId) : undefined;
    const categories = parseStringArray(row.child.categories) as ServiceCategory[];
    const logoPath = toStoredPublicPath(row.child.logoPath);
    const coverPath = toStoredPublicPath(row.child.coverPath);

    const offerings = await this.db.instance
      .select()
      .from(serviceOfferings)
      .where(
        and(
          eq(serviceOfferings.businessId, row.parent.id),
          eq(serviceOfferings.status, "ACTIVE"),
          isNull(serviceOfferings.deletedAt),
          sql`${serviceOfferings.publishedAt} IS NOT NULL`,
        ),
      )
      .orderBy(desc(serviceOfferings.publishedAt))
      .limit(40);

    return {
      id: row.parent.id,
      slug: row.parent.slug,
      kind: "SERVICE" as const,
      name: row.child.name,
      displayName: row.child.name,
      description: row.child.description,
      logoPath,
      coverPath,
      logoUrl: toPublicMediaUrl(logoPath),
      coverUrl: toPublicMediaUrl(coverPath),
      categories,
      categoryMeta: categories.map((id) => getServiceCategoryConfig(id)),
      coverageProvinceIds: Array.isArray(row.child.coverageProvinceIds)
        ? row.child.coverageProvinceIds
        : [],
      coverageNationwide: row.child.coverageNationwide,
      coverageNotes: row.child.coverageNotes,
      defaultServiceRadiusKm: row.child.defaultServiceRadiusKm,
      presenceSharingEnabled: row.child.presenceSharingEnabled,
      yearsOfExperience: row.child.yearsOfExperience,
      interestTags: parseStringArray(row.child.interestTags),
      trustLevel: row.parent.trustLevel,
      trustScore: row.parent.trustScore,
      contactPhone: row.parent.contactPhone,
      whatsappPhone: row.parent.whatsappPhone,
      websiteUrl: row.parent.websiteUrl,
      instagramUrl: row.parent.instagramUrl,
      telegramUrl: row.parent.telegramUrl,
      provinceId: row.child.provinceId,
      cityId: row.child.cityId,
      latitude: row.child.latitude,
      longitude: row.child.longitude,
      address: row.child.address,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      locationLabel: location?.label ?? null,
      publishedAt: row.parent.publishedAt,
      offerings: await Promise.all(
        offerings.map((o) => serviceOfferingServiceInstance.serialize(o, { includeMedia: true })),
      ),
    };
  }
}

export const serviceDirectoryServiceInstance = new ServiceDirectoryService(dbServiceInstance);
