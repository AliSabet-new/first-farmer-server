import { and, asc, count, desc, eq, isNull, like, sql } from "drizzle-orm";

import {
  businessProfiles,
  cities,
  serviceBusinessProfiles,
  serviceOfferingMedia,
  serviceOfferings,
  servicePresence,
} from "@/config";
import { ErrorDefinitions, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance } from "@modules/location";
import { businessServiceInstance } from "@modules/business/business.service";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";
import type { ServiceCategory } from "@/config/schema/enums";
import type {
  CreateServiceOfferingSchemaType,
  PublicServiceOfferingQuerySchemaType,
  ServiceOfferingMineQuerySchemaType,
  UpdateServiceOfferingSchemaType,
} from "@modules/service-providers/service.dto";
import {
  bboxAround,
  haversineKm,
  parseCoord,
} from "@modules/service-providers/service-geo.utils";
import {
  normalizeMediaPaths,
  parseModes,
  parseSpecialtyJson,
  resolveServiceCategoryParam,
  toPublicMediaUrl,
} from "@modules/service-providers/service.utils";
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";

type OfferingRow = typeof serviceOfferings.$inferSelect;

export class ServiceOfferingService {
  constructor(private readonly db: DBService) {}

  async listMine(userId: number, query: ServiceOfferingMineQuerySchemaType) {
    const { parent } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    const { page, limit, category, status, isAvailable } = query;

    const where = and(
      eq(serviceOfferings.businessId, parent.id),
      isNull(serviceOfferings.deletedAt),
      category ? eq(serviceOfferings.category, category) : undefined,
      status ? eq(serviceOfferings.status, status) : undefined,
      isAvailable != null ? eq(serviceOfferings.isAvailable, isAvailable) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(serviceOfferings)
        .where(where)
        .orderBy(asc(serviceOfferings.sortOrder), desc(serviceOfferings.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(serviceOfferings).where(where),
    ]);

    return {
      data: await Promise.all(rows.map((row) => this.serialize(row, { includeMedia: true }))),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getMine(userId: number, id: number) {
    const { parent } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    const row = await this.requireOwnedOffering(parent.id, id);
    return this.serialize(row, { includeMedia: true });
  }

  async create(userId: number, data: CreateServiceOfferingSchemaType, mediaPaths: string[]) {
    const { parent, child } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    this.assertCategoryAllowed(child.categories, data.category);

    let provinceId: number | null = null;
    let cityId: number | null = data.cityId ?? null;
    if (cityId != null) {
      const city = await locationServiceInstance.resolveCity(this.db.instance, cityId);
      if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);
      provinceId = city.provinceId;
      cityId = city.cityId;
    }

    const publish = data.publish !== false;
    const [inserted] = await this.db.instance
      .insert(serviceOfferings)
      .values({
        businessId: parent.id,
        category: data.category,
        title: data.title.trim(),
        description: data.description?.trim() || null,
        modes: data.modes,
        status: data.status ?? "ACTIVE",
        isAvailable: data.isAvailable ?? true,
        includesOperator: data.includesOperator ?? true,
        pricingBasis: data.pricingBasis,
        priceRate: data.priceRate != null ? toDecimalString(data.priceRate) : null,
        priceNegotiable: data.priceNegotiable ?? false,
        currency: data.currency,
        provinceId,
        cityId,
        baseLatitude: data.baseLatitude != null ? toDecimalString(data.baseLatitude) : null,
        baseLongitude: data.baseLongitude != null ? toDecimalString(data.baseLongitude) : null,
        baseAddress: data.baseAddress?.trim() || null,
        serviceRadiusKm: data.serviceRadiusKm ?? child.defaultServiceRadiusKm ?? null,
        specialtyJson: data.specialtyJson ?? {},
        sortOrder: data.sortOrder ?? 0,
        publishedAt: publish ? new Date() : null,
      })
      .$returningId();

    await this.replaceMedia(inserted.id, mediaPaths);
    return this.getMine(userId, inserted.id);
  }

  async update(
    userId: number,
    id: number,
    data: UpdateServiceOfferingSchemaType,
    mediaPaths?: string[],
  ) {
    const { parent, child } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    const existing = await this.requireOwnedOffering(parent.id, id);

    if (data.category) this.assertCategoryAllowed(child.categories, data.category);

    const payload: Record<string, unknown> = {};
    if (data.category !== undefined) payload.category = data.category;
    if (data.title !== undefined) payload.title = data.title.trim();
    if (data.description !== undefined) payload.description = data.description?.trim() || null;
    if (data.modes !== undefined) payload.modes = data.modes;
    if (data.status !== undefined) payload.status = data.status;
    if (data.isAvailable !== undefined) payload.isAvailable = data.isAvailable;
    if (data.includesOperator !== undefined) payload.includesOperator = data.includesOperator;
    if (data.pricingBasis !== undefined) payload.pricingBasis = data.pricingBasis;
    if (data.priceRate !== undefined) {
      payload.priceRate = data.priceRate != null ? toDecimalString(data.priceRate) : null;
    }
    if (data.priceNegotiable !== undefined) payload.priceNegotiable = data.priceNegotiable;
    if (data.currency !== undefined) payload.currency = data.currency;
    if (data.cityId !== undefined) {
      if (data.cityId == null) {
        payload.cityId = null;
        payload.provinceId = null;
      } else {
        const city = await locationServiceInstance.resolveCity(this.db.instance, data.cityId);
        if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);
        payload.cityId = city.cityId;
        payload.provinceId = city.provinceId;
      }
    }
    if (data.baseLatitude !== undefined) {
      payload.baseLatitude = data.baseLatitude != null ? toDecimalString(data.baseLatitude) : null;
    }
    if (data.baseLongitude !== undefined) {
      payload.baseLongitude = data.baseLongitude != null ? toDecimalString(data.baseLongitude) : null;
    }
    if (data.baseAddress !== undefined) payload.baseAddress = data.baseAddress?.trim() || null;
    if (data.serviceRadiusKm !== undefined) payload.serviceRadiusKm = data.serviceRadiusKm;
    if (data.specialtyJson !== undefined) payload.specialtyJson = data.specialtyJson;
    if (data.sortOrder !== undefined) payload.sortOrder = data.sortOrder;
    if (data.publish === true && !existing.publishedAt) payload.publishedAt = new Date();
    if (data.publish === false) payload.publishedAt = null;

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(serviceOfferings).set(payload).where(eq(serviceOfferings.id, id));
    }
    if (mediaPaths !== undefined) {
      await this.replaceMedia(id, mediaPaths);
    }
    return this.getMine(userId, id);
  }

  async remove(userId: number, id: number) {
    const { parent } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    await this.requireOwnedOffering(parent.id, id);
    await this.db.instance
      .update(serviceOfferings)
      .set({ deletedAt: new Date(), status: "INACTIVE", isAvailable: false })
      .where(eq(serviceOfferings.id, id));
    return { id, deleted: true };
  }

  async listPublicByCategory(categoryParam: string, query: PublicServiceOfferingQuerySchemaType) {
    const config = resolveServiceCategoryParam(categoryParam);
    const category = config.id;
    const { page, limit, cityId, provinceId, availableOnly, search, pricingBasis, lat, lng, radiusKm, sort } =
      query;
    const needle = search?.trim();

    let geoFilter: ReturnType<typeof bboxAround> | null = null;
    if (lat != null && lng != null) {
      geoFilter = bboxAround(lat, lng, radiusKm ?? 50);
    }

    const where = and(
      eq(serviceOfferings.category, category),
      eq(serviceOfferings.status, "ACTIVE"),
      isNull(serviceOfferings.deletedAt),
      sql`${serviceOfferings.publishedAt} IS NOT NULL`,
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      eq(serviceBusinessProfiles.status, "ACTIVE"),
      availableOnly ? eq(serviceOfferings.isAvailable, true) : undefined,
      cityId ? eq(serviceOfferings.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      pricingBasis ? eq(serviceOfferings.pricingBasis, pricingBasis) : undefined,
      needle ? like(serviceOfferings.title, `%${needle}%`) : undefined,
      geoFilter
        ? and(
            sql`COALESCE(${servicePresence.latitude}, ${serviceOfferings.baseLatitude}) BETWEEN ${geoFilter.minLat} AND ${geoFilter.maxLat}`,
            sql`COALESCE(${servicePresence.longitude}, ${serviceOfferings.baseLongitude}) BETWEEN ${geoFilter.minLng} AND ${geoFilter.maxLng}`,
          )
        : undefined,
    );

    const orderBy =
      sort === "newest"
        ? [desc(serviceOfferings.publishedAt), desc(serviceOfferings.id)]
        : sort === "price_asc"
          ? [asc(serviceOfferings.priceRate), desc(serviceOfferings.id)]
          : sort === "price_desc"
            ? [desc(serviceOfferings.priceRate), desc(serviceOfferings.id)]
            : [desc(serviceOfferings.publishedAt), desc(serviceOfferings.id)];

    const base = this.db.instance
      .select({
        offering: serviceOfferings,
        businessName: serviceBusinessProfiles.name,
        businessSlug: businessProfiles.slug,
        logoPath: serviceBusinessProfiles.logoPath,
        trustLevel: businessProfiles.trustLevel,
        presenceLat: servicePresence.latitude,
        presenceLng: servicePresence.longitude,
        presenceStatus: servicePresence.status,
        presenceUpdatedAt: servicePresence.updatedAt,
      })
      .from(serviceOfferings)
      .innerJoin(businessProfiles, eq(businessProfiles.id, serviceOfferings.businessId))
      .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, serviceOfferings.businessId))
      .leftJoin(cities, eq(cities.id, serviceOfferings.cityId))
      .leftJoin(servicePresence, eq(servicePresence.offeringId, serviceOfferings.id));

    const [rows, [{ total }]] = await Promise.all([
      base.where(where).orderBy(...orderBy).limit(limit).offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(serviceOfferings)
        .innerJoin(businessProfiles, eq(businessProfiles.id, serviceOfferings.businessId))
        .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, serviceOfferings.businessId))
        .leftJoin(cities, eq(cities.id, serviceOfferings.cityId))
        .leftJoin(servicePresence, eq(servicePresence.offeringId, serviceOfferings.id))
        .where(where),
    ]);

    let data = await Promise.all(
      rows.map(async (row) => {
        const serialized = await this.serialize(row.offering, {
          includeMedia: true,
          business: {
            name: row.businessName,
            slug: row.businessSlug,
            logoPath: row.logoPath,
            trustLevel: row.trustLevel,
          },
          presence: {
            latitude: row.presenceLat,
            longitude: row.presenceLng,
            status: row.presenceStatus,
            updatedAt: row.presenceUpdatedAt,
          },
        });
        const mapLat = parseCoord(row.presenceLat) ?? parseCoord(row.offering.baseLatitude);
        const mapLng = parseCoord(row.presenceLng) ?? parseCoord(row.offering.baseLongitude);
        const distanceKm =
          lat != null && lng != null && mapLat != null && mapLng != null
            ? Math.round(haversineKm(lat, lng, mapLat, mapLng) * 10) / 10
            : null;
        return { ...serialized, distanceKm };
      }),
    );

    if (sort === "distance" && lat != null && lng != null) {
      data = data.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }

    return {
      category: config,
      data,
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getPublic(id: number) {
    const [row] = await this.db.instance
      .select({
        offering: serviceOfferings,
        businessName: serviceBusinessProfiles.name,
        businessSlug: businessProfiles.slug,
        logoPath: serviceBusinessProfiles.logoPath,
        trustLevel: businessProfiles.trustLevel,
        presenceLat: servicePresence.latitude,
        presenceLng: servicePresence.longitude,
        presenceStatus: servicePresence.status,
        presenceUpdatedAt: servicePresence.updatedAt,
      })
      .from(serviceOfferings)
      .innerJoin(businessProfiles, eq(businessProfiles.id, serviceOfferings.businessId))
      .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, serviceOfferings.businessId))
      .leftJoin(servicePresence, eq(servicePresence.offeringId, serviceOfferings.id))
      .where(
        and(
          eq(serviceOfferings.id, id),
          eq(serviceOfferings.status, "ACTIVE"),
          isNull(serviceOfferings.deletedAt),
          sql`${serviceOfferings.publishedAt} IS NOT NULL`,
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(serviceBusinessProfiles.status, "ACTIVE"),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.serialize(row.offering, {
      includeMedia: true,
      business: {
        name: row.businessName,
        slug: row.businessSlug,
        logoPath: row.logoPath,
        trustLevel: row.trustLevel,
      },
      presence: {
        latitude: row.presenceLat,
        longitude: row.presenceLng,
        status: row.presenceStatus,
        updatedAt: row.presenceUpdatedAt,
      },
    });
  }

  async requireOwnedOffering(businessId: number, id: number) {
    const [row] = await this.db.instance
      .select()
      .from(serviceOfferings)
      .where(
        and(
          eq(serviceOfferings.id, id),
          eq(serviceOfferings.businessId, businessId),
          isNull(serviceOfferings.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private assertCategoryAllowed(rawCategories: unknown, category: ServiceCategory) {
    const allowed = Array.isArray(rawCategories)
      ? (rawCategories as string[])
      : [];
    if (!allowed.includes(category)) {
      throw new AppError("این دسته خدمات برای پروفایل شما تأیید نشده است.", 403);
    }
  }

  private async replaceMedia(offeringId: number, mediaPaths: string[]) {
    const paths = normalizeMediaPaths(mediaPaths);
    await this.db.instance.delete(serviceOfferingMedia).where(eq(serviceOfferingMedia.offeringId, offeringId));
    if (paths.length === 0) return;
    await this.db.instance.insert(serviceOfferingMedia).values(
      paths.map((filePath, index) => ({
        offeringId,
        filePath,
        mediaKind: "IMAGE" as const,
        sortOrder: index,
      })),
    );
  }

  private async loadMedia(offeringId: number) {
    const rows = await this.db.instance
      .select()
      .from(serviceOfferingMedia)
      .where(and(eq(serviceOfferingMedia.offeringId, offeringId), isNull(serviceOfferingMedia.deletedAt)))
      .orderBy(asc(serviceOfferingMedia.sortOrder), asc(serviceOfferingMedia.id));
    return rows.map((row) => {
      const path = toStoredPublicPath(row.filePath);
      return {
        id: row.id,
        path,
        url: toPublicMediaUrl(path),
        mediaKind: row.mediaKind,
        sortOrder: row.sortOrder,
      };
    });
  }

  async serialize(
    row: OfferingRow,
    opts?: {
      includeMedia?: boolean;
      business?: { name: string; slug: string; logoPath: string | null; trustLevel: number | null };
      presence?: {
        latitude: string | null;
        longitude: string | null;
        status: string | null;
        updatedAt: Date | null;
      };
    },
  ) {
    const media = opts?.includeMedia ? await this.loadMedia(row.id) : undefined;
    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      row.cityId != null ? [row.cityId] : [],
    );
    const location = row.cityId != null ? labels.get(row.cityId) : undefined;
    const category = getServiceCategoryConfig(row.category);

    return {
      id: row.id,
      businessId: row.businessId,
      category: row.category,
      categoryMeta: category,
      title: row.title,
      description: row.description,
      modes: parseModes(row.modes),
      status: row.status,
      isAvailable: row.isAvailable,
      includesOperator: row.includesOperator,
      pricingBasis: row.pricingBasis,
      priceRate: row.priceRate,
      priceNegotiable: row.priceNegotiable,
      currency: row.currency,
      provinceId: row.provinceId,
      cityId: row.cityId,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      locationLabel: location?.label ?? null,
      baseLatitude: row.baseLatitude,
      baseLongitude: row.baseLongitude,
      baseAddress: row.baseAddress,
      serviceRadiusKm: row.serviceRadiusKm,
      specialtyJson: parseSpecialtyJson(row.specialtyJson),
      sortOrder: row.sortOrder,
      publishedAt: row.publishedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      media,
      coverUrl: media?.[0]?.url ?? null,
      business: opts?.business
        ? {
            id: row.businessId,
            name: opts.business.name,
            slug: opts.business.slug,
            logoUrl: toPublicMediaUrl(opts.business.logoPath),
            trustLevel: opts.business.trustLevel,
          }
        : undefined,
      presence: opts?.presence
        ? {
            latitude: opts.presence.latitude,
            longitude: opts.presence.longitude,
            status: opts.presence.status,
            updatedAt: opts.presence.updatedAt,
          }
        : undefined,
    };
  }
}

export const serviceOfferingServiceInstance = new ServiceOfferingService(dbServiceInstance);
