import { and, asc, count, desc, eq, gte, isNull, like, sql } from "drizzle-orm";

import { serviceOfferings, serviceOfferingMedia, servicePresence, serviceProfiles } from "@/config";
import { ErrorDefinitions, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";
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
  parseSpecialtyJson,
  resolveServiceCategoryParam,
  toPublicMediaUrl,
} from "@modules/service-providers/service.utils";
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";
import { SERVICE_TRUST_LEVEL } from "@modules/service-providers/service-trust.constants";
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";

type OfferingRow = typeof serviceOfferings.$inferSelect;

export class ServiceOfferingService {
  constructor(private readonly db: DBService) {}

  async listMine(userId: number, query: ServiceOfferingMineQuerySchemaType) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const { page, limit, category, status, isAvailable } = query;

    const where = and(
      eq(serviceOfferings.serviceProfileId, profile.id),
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
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const row = await this.requireOwnedOffering(profile.id, id);
    return this.serialize(row, { includeMedia: true });
  }

  async create(userId: number, data: CreateServiceOfferingSchemaType, mediaPaths: string[]) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    this.assertCategoryAllowed(profile.categories, data.category);

    const publish = data.publish !== false;
    const [inserted] = await this.db.instance
      .insert(serviceOfferings)
      .values({
        serviceProfileId: profile.id,
        category: data.category,
        title: data.title.trim(),
        description: data.description?.trim() || null,
        status: data.status ?? "ACTIVE",
        isAvailable: data.isAvailable ?? true,
        includesOperator: data.includesOperator ?? true,
        pricingBasis: data.pricingBasis,
        priceRate: data.priceRate != null ? toDecimalString(data.priceRate) : null,
        priceNegotiable: data.priceNegotiable ?? false,
        currency: data.currency,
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
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const existing = await this.requireOwnedOffering(profile.id, id);

    if (data.category) this.assertCategoryAllowed(profile.categories, data.category);

    const payload: Record<string, unknown> = {};
    if (data.category !== undefined) payload.category = data.category;
    if (data.title !== undefined) payload.title = data.title.trim();
    if (data.description !== undefined) payload.description = data.description?.trim() || null;
    if (data.status !== undefined) payload.status = data.status;
    if (data.isAvailable !== undefined) payload.isAvailable = data.isAvailable;
    if (data.includesOperator !== undefined) payload.includesOperator = data.includesOperator;
    if (data.pricingBasis !== undefined) payload.pricingBasis = data.pricingBasis;
    if (data.priceRate !== undefined) {
      payload.priceRate = data.priceRate != null ? toDecimalString(data.priceRate) : null;
    }
    if (data.priceNegotiable !== undefined) payload.priceNegotiable = data.priceNegotiable;
    if (data.currency !== undefined) payload.currency = data.currency;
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
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    await this.requireOwnedOffering(profile.id, id);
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
      eq(serviceProfiles.status, "ACTIVE"),
      isNull(serviceProfiles.deletedAt),
      gte(serviceProfiles.trustLevel, SERVICE_TRUST_LEVEL.VERIFIED),
      availableOnly ? eq(serviceOfferings.isAvailable, true) : undefined,
      cityId ? eq(serviceProfiles.cityId, cityId) : undefined,
      provinceId ? eq(serviceProfiles.provinceId, provinceId) : undefined,
      pricingBasis ? eq(serviceOfferings.pricingBasis, pricingBasis) : undefined,
      needle ? like(serviceOfferings.title, `%${needle}%`) : undefined,
      geoFilter
        ? and(
            sql`COALESCE(${servicePresence.latitude}, ${serviceProfiles.latitude}) BETWEEN ${geoFilter.minLat} AND ${geoFilter.maxLat}`,
            sql`COALESCE(${servicePresence.longitude}, ${serviceProfiles.longitude}) BETWEEN ${geoFilter.minLng} AND ${geoFilter.maxLng}`,
          )
        : undefined,
    );

    // Hard lanes: paid/featured → verified → unverified; price sorts stay price-primary.
    const trustLane = desc(serviceProfiles.trustLevel);
    const orderBy =
      sort === "newest"
        ? [trustLane, desc(serviceOfferings.publishedAt), desc(serviceOfferings.id)]
        : sort === "price_asc"
          ? [asc(serviceOfferings.priceRate), trustLane, desc(serviceOfferings.id)]
          : sort === "price_desc"
            ? [desc(serviceOfferings.priceRate), trustLane, desc(serviceOfferings.id)]
            : [trustLane, desc(serviceOfferings.publishedAt), desc(serviceOfferings.id)];

    const base = this.db.instance
      .select({
        offering: serviceOfferings,
        profileName: serviceProfiles.name,
        profileSlug: serviceProfiles.slug,
        logoPath: serviceProfiles.logoPath,
        trustLevel: serviceProfiles.trustLevel,
        profileLat: serviceProfiles.latitude,
        profileLng: serviceProfiles.longitude,
        presenceLat: servicePresence.latitude,
        presenceLng: servicePresence.longitude,
        presenceStatus: servicePresence.status,
        presenceUpdatedAt: servicePresence.updatedAt,
      })
      .from(serviceOfferings)
      .innerJoin(serviceProfiles, eq(serviceProfiles.id, serviceOfferings.serviceProfileId))
      .leftJoin(servicePresence, eq(servicePresence.serviceProfileId, serviceOfferings.serviceProfileId));

    const [rows, [{ total }]] = await Promise.all([
      base.where(where).orderBy(...orderBy).limit(limit).offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(serviceOfferings)
        .innerJoin(serviceProfiles, eq(serviceProfiles.id, serviceOfferings.serviceProfileId))
        .leftJoin(servicePresence, eq(servicePresence.serviceProfileId, serviceOfferings.serviceProfileId))
        .where(where),
    ]);

    let data = await Promise.all(
      rows.map(async (row) => {
        const serialized = await this.serialize(row.offering, {
          includeMedia: true,
          serviceProfile: {
            name: row.profileName,
            slug: row.profileSlug,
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
        const mapLat = parseCoord(row.presenceLat) ?? parseCoord(row.profileLat);
        const mapLng = parseCoord(row.presenceLng) ?? parseCoord(row.profileLng);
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
        profileName: serviceProfiles.name,
        profileSlug: serviceProfiles.slug,
        logoPath: serviceProfiles.logoPath,
        trustLevel: serviceProfiles.trustLevel,
        presenceLat: servicePresence.latitude,
        presenceLng: servicePresence.longitude,
        presenceStatus: servicePresence.status,
        presenceUpdatedAt: servicePresence.updatedAt,
      })
      .from(serviceOfferings)
      .innerJoin(serviceProfiles, eq(serviceProfiles.id, serviceOfferings.serviceProfileId))
      .leftJoin(servicePresence, eq(servicePresence.serviceProfileId, serviceOfferings.serviceProfileId))
      .where(
        and(
          eq(serviceOfferings.id, id),
          eq(serviceOfferings.status, "ACTIVE"),
          isNull(serviceOfferings.deletedAt),
          sql`${serviceOfferings.publishedAt} IS NOT NULL`,
          eq(serviceProfiles.status, "ACTIVE"),
          isNull(serviceProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.serialize(row.offering, {
      includeMedia: true,
      serviceProfile: {
        name: row.profileName,
        slug: row.profileSlug,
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

  async requireOwnedOffering(serviceProfileId: number, id: number) {
    const [row] = await this.db.instance
      .select()
      .from(serviceOfferings)
      .where(
        and(
          eq(serviceOfferings.id, id),
          eq(serviceOfferings.serviceProfileId, serviceProfileId),
          isNull(serviceOfferings.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private assertCategoryAllowed(rawCategories: unknown, category: ServiceCategory) {
    const allowed = Array.isArray(rawCategories) ? (rawCategories as string[]) : [];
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
      serviceProfile?: { name: string; slug: string; logoPath: string | null; trustLevel: number | null };
      /** @deprecated Prefer serviceProfile */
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
    const category = getServiceCategoryConfig(row.category);
    const profileInfo = opts?.serviceProfile ?? opts?.business;
    const profilePayload = profileInfo
      ? {
          id: row.serviceProfileId,
          name: profileInfo.name,
          slug: profileInfo.slug,
          logoUrl: toPublicMediaUrl(profileInfo.logoPath),
          trustLevel: profileInfo.trustLevel,
        }
      : undefined;

    return {
      id: row.id,
      serviceProfileId: row.serviceProfileId,
      category: row.category,
      categoryMeta: category,
      title: row.title,
      description: row.description,
      status: row.status,
      isAvailable: row.isAvailable,
      includesOperator: row.includesOperator,
      pricingBasis: row.pricingBasis,
      priceRate: row.priceRate,
      priceNegotiable: row.priceNegotiable,
      currency: row.currency,
      specialtyJson: parseSpecialtyJson(row.specialtyJson),
      sortOrder: row.sortOrder,
      publishedAt: row.publishedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      media,
      coverUrl: media?.[0]?.url ?? null,
      serviceProfile: profilePayload,
      /** @deprecated Prefer serviceProfile / serviceProfileId */
      business: profilePayload,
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
