import { and, asc, eq, gte, inArray, isNull, sql } from "drizzle-orm";

import { serviceOfferings, servicePresence, serviceProfiles } from "@/config";
import { locationServiceInstance } from "@modules/location";
import { toDecimalString } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { SERVICE_TRUST_LEVEL } from "@modules/business/trust-access.utils";
import { platformSettingsServiceInstance } from "@modules/platform-settings/platform-settings.service";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";
import { SERVICE_CATEGORIES, type ServiceCategory, type ServicePresenceStatus } from "@/config/schema/enums";
import type {
  ServiceMarkersQuerySchemaType,
  UpsertServicePresenceSchemaType,
} from "@modules/service-providers/service.dto";
import {
  bboxAround,
  encodeGeohash,
  haversineKm,
  normalizeIranCoords,
  parseCoord,
} from "@modules/service-providers/service-geo.utils";
import { resolveServiceCategoryParam, toPublicMediaUrl } from "@modules/service-providers/service.utils";
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";

const DEFAULT_TTL_SECONDS = 600;
const DEFAULT_MIN_INTERVAL_SECONDS = 10;

export class ServicePresenceService {
  constructor(private readonly db: DBService) {}

  private async settings() {
    const raw = (await platformSettingsServiceInstance.get("service_marketplace")) as Record<string, unknown>;
    return {
      enabled: raw.enabled !== false,
      liveMapEnabled: raw.liveMapEnabled !== false,
      presenceTtlSeconds: Number(raw.presenceTtlSeconds ?? DEFAULT_TTL_SECONDS) || DEFAULT_TTL_SECONDS,
      presenceMinIntervalSeconds:
        Number(raw.presenceMinIntervalSeconds ?? DEFAULT_MIN_INTERVAL_SECONDS) || DEFAULT_MIN_INTERVAL_SECONDS,
    };
  }

  private resolveLiveCategory(rawCategories: unknown): ServiceCategory {
    const categories = Array.isArray(rawCategories) ? (rawCategories as string[]) : [];
    for (const id of categories) {
      if (!(SERVICE_CATEGORIES as readonly string[]).includes(id)) continue;
      const config = getServiceCategoryConfig(id as ServiceCategory);
      if (config.supportsLivePresence && config.locationPolicy === "LIVE") {
        return config.id;
      }
    }
    throw new AppError("این پروفایل دسته خدمات با موقعیت زنده ندارد.", 400);
  }

  private serializePresence(row: {
    serviceProfileId: number;
    category: ServiceCategory;
    latitude: string | number;
    longitude: string | number;
    status: ServicePresenceStatus | string;
    geohash: string | null;
    updatedAt: Date;
    slug?: string | null;
    name?: string | null;
    logoPath?: string | null;
  }) {
    return {
      serviceProfileId: row.serviceProfileId,
      category: row.category,
      latitude: typeof row.latitude === "number" ? row.latitude : parseCoord(row.latitude)!,
      longitude: typeof row.longitude === "number" ? row.longitude : parseCoord(row.longitude)!,
      status: row.status,
      geohash: row.geohash,
      updatedAt: row.updatedAt,
      slug: row.slug ?? null,
      name: row.name ?? null,
      logoUrl: toPublicMediaUrl(row.logoPath ?? null),
    };
  }

  async upsert(userId: number, data: UpsertServicePresenceSchemaType) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    if (!profile.presenceSharingEnabled) {
      throw new AppError("اشتراک موقعیت زنده برای این پروفایل فعال نیست.", 403);
    }

    const category = this.resolveLiveCategory(profile.categories);

    const [existing] = await this.db.instance
      .select()
      .from(servicePresence)
      .where(eq(servicePresence.serviceProfileId, profile.id))
      .limit(1);

    const hasCoords = data.latitude != null && data.longitude != null;
    if (!hasCoords) {
      if (!existing) {
        throw new AppError("ابتدا یک موقعیت مکانی ارسال کنید.", 400);
      }
      const status = data.status ?? existing.status;
      await this.db.instance
        .update(servicePresence)
        .set({
          status,
          source: data.source ?? "MANUAL",
          updatedAt: new Date(),
        })
        .where(eq(servicePresence.id, existing.id));
      return this.serializePresence({
        serviceProfileId: profile.id,
        category: existing.category,
        latitude: existing.latitude,
        longitude: existing.longitude,
        status,
        geohash: existing.geohash,
        updatedAt: new Date(),
        slug: profile.slug,
        name: profile.name,
        logoPath: profile.logoPath,
      });
    }

    const settings = await this.settings();
    if (existing) {
      const elapsedMs = Date.now() - new Date(existing.updatedAt).getTime();
      if (elapsedMs < settings.presenceMinIntervalSeconds * 1000) {
        throw new AppError("لطفاً کمی صبر کنید و دوباره موقعیت را ارسال کنید.", 429);
      }
    }

    const latitude = data.latitude!;
    const longitude = data.longitude!;
    const geohash = encodeGeohash(latitude, longitude);
    const status = data.status ?? "AVAILABLE";
    const values = {
      serviceProfileId: profile.id,
      category,
      latitude: toDecimalString(latitude)!,
      longitude: toDecimalString(longitude)!,
      accuracyM: data.accuracyM != null ? toDecimalString(data.accuracyM) : null,
      heading: data.heading != null ? toDecimalString(data.heading) : null,
      speedKmh: data.speedKmh != null ? toDecimalString(data.speedKmh) : null,
      status,
      source: data.source ?? ("APP" as const),
      geohash,
      updatedAt: new Date(),
    };

    if (existing) {
      await this.db.instance.update(servicePresence).set(values).where(eq(servicePresence.id, existing.id));
    } else {
      await this.db.instance.insert(servicePresence).values(values);
    }

    return this.serializePresence({
      serviceProfileId: profile.id,
      category,
      latitude,
      longitude,
      status,
      geohash,
      updatedAt: new Date(),
      slug: profile.slug,
      name: profile.name,
      logoPath: profile.logoPath,
    });
  }

  /**
   * Job lifecycle: snap pin to field coords (BUSY on start, AVAILABLE on complete, OFFLINE on cancel).
   * Bypasses rate limit; auto-enables presence sharing when starting a job.
   */
  async applyJobDrivenPresence(input: {
    serviceProfileId: number;
    category: ServiceCategory;
    latitude: number;
    longitude: number;
    status: Extract<ServicePresenceStatus, "BUSY" | "AVAILABLE" | "OFFLINE">;
    autoEnableSharing?: boolean;
    activeRequestId?: number | null;
  }) {
    const config = getServiceCategoryConfig(input.category);
    if (!config.supportsLivePresence || config.locationPolicy !== "LIVE") {
      return null;
    }

    if (input.autoEnableSharing) {
      await this.db.instance
        .update(serviceProfiles)
        .set({ presenceSharingEnabled: true })
        .where(eq(serviceProfiles.id, input.serviceProfileId));
    }

    const geohash = encodeGeohash(input.latitude, input.longitude);
    const values = {
      serviceProfileId: input.serviceProfileId,
      category: input.category,
      latitude: toDecimalString(input.latitude)!,
      longitude: toDecimalString(input.longitude)!,
      accuracyM: null as string | null,
      heading: null as string | null,
      speedKmh: null as string | null,
      status: input.status,
      source: "JOB" as const,
      geohash,
      updatedAt: new Date(),
      ...(input.activeRequestId !== undefined ? { activeRequestId: input.activeRequestId } : {}),
    };

    const [existing] = await this.db.instance
      .select({ id: servicePresence.id })
      .from(servicePresence)
      .where(eq(servicePresence.serviceProfileId, input.serviceProfileId))
      .limit(1);

    if (existing) {
      await this.db.instance.update(servicePresence).set(values).where(eq(servicePresence.id, existing.id));
    } else {
      await this.db.instance.insert(servicePresence).values({
        ...values,
        activeRequestId: input.activeRequestId ?? null,
      });
    }

    return {
      serviceProfileId: input.serviceProfileId,
      status: input.status,
      latitude: input.latitude,
      longitude: input.longitude,
      activeRequestId: input.activeRequestId ?? null,
    };
  }

  async setBusy(input: {
    serviceProfileId: number;
    category: ServiceCategory;
    latitude: number;
    longitude: number;
    activeRequestId?: number | null;
    autoEnableSharing?: boolean;
  }) {
    return this.applyJobDrivenPresence({ ...input, status: "BUSY" });
  }

  async setSharing(userId: number, enabled: boolean) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    await this.db.instance
      .update(serviceProfiles)
      .set({ presenceSharingEnabled: enabled })
      .where(eq(serviceProfiles.id, profile.id));
    return { presenceSharingEnabled: enabled };
  }

  async setOffline(userId: number) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    await this.db.instance
      .update(servicePresence)
      .set({ status: "OFFLINE", source: "MANUAL", updatedAt: new Date(), activeRequestId: null })
      .where(eq(servicePresence.serviceProfileId, profile.id));
    return { serviceProfileId: profile.id, status: "OFFLINE" as const };
  }

  async listMarkers(categoryParam: string, query: ServiceMarkersQuerySchemaType) {
    const config = resolveServiceCategoryParam(categoryParam);
    if (config.locationPolicy === "NONE") {
      return { category: config, ttlSeconds: DEFAULT_TTL_SECONDS, markers: [] as const };
    }

    const settings = await this.settings();

    let minLat = query.minLat;
    let maxLat = query.maxLat;
    let minLng = query.minLng;
    let maxLng = query.maxLng;
    if (query.lat != null && query.lng != null) {
      const box = bboxAround(query.lat, query.lng, query.radiusKm ?? 40);
      minLat = box.minLat;
      maxLat = box.maxLat;
      minLng = box.minLng;
      maxLng = box.maxLng;
    }

    const staleBefore = new Date(Date.now() - settings.presenceTtlSeconds * 1000);
    const categoryNeedle = `%${config.id}%`;

    // Profile HQ pins — only verified (trust ≥ 2) providers appear on the map.
    // Unverified profiles stay discoverable in the directory list only.
    const profileWhere = and(
      eq(serviceProfiles.status, "ACTIVE"),
      isNull(serviceProfiles.deletedAt),
      gte(serviceProfiles.trustLevel, SERVICE_TRUST_LEVEL.VERIFIED),
      sql`${serviceProfiles.latitude} IS NOT NULL`,
      sql`${serviceProfiles.longitude} IS NOT NULL`,
      sql`CAST(${serviceProfiles.categories} AS CHAR) LIKE ${categoryNeedle}`,
      minLat != null ? sql`${serviceProfiles.latitude} >= ${String(minLat)}` : undefined,
      maxLat != null ? sql`${serviceProfiles.latitude} <= ${String(maxLat)}` : undefined,
      minLng != null ? sql`${serviceProfiles.longitude} >= ${String(minLng)}` : undefined,
      maxLng != null ? sql`${serviceProfiles.longitude} <= ${String(maxLng)}` : undefined,
    );

    const profileRows = await this.db.instance
      .select({
        serviceProfileId: serviceProfiles.id,
        slug: serviceProfiles.slug,
        name: serviceProfiles.name,
        cityId: serviceProfiles.cityId,
        latitude: serviceProfiles.latitude,
        longitude: serviceProfiles.longitude,
        logoPath: serviceProfiles.logoPath,
        coverPath: serviceProfiles.coverPath,
        updatedAt: serviceProfiles.updatedAt,
      })
      .from(serviceProfiles)
      .where(profileWhere)
      .limit(query.limit);

    const profileIds = profileRows.map((row) => row.serviceProfileId);
    const cityLabels =
      profileIds.length > 0
        ? await locationServiceInstance.getLabelsByCityIds(
            this.db.instance,
            profileRows
              .map((row) => row.cityId)
              .filter((id): id is number => id != null),
          )
        : new Map<number, { cityName?: string; provinceName?: string; label?: string }>();

    const rateByProfile = new Map<
      number,
      { priceRate: string | null; pricingBasis: string }
    >();
    if (profileIds.length > 0) {
      const rateRows = await this.db.instance
        .select({
          serviceProfileId: serviceOfferings.serviceProfileId,
          priceRate: serviceOfferings.priceRate,
          pricingBasis: serviceOfferings.pricingBasis,
        })
        .from(serviceOfferings)
        .where(
          and(
            inArray(serviceOfferings.serviceProfileId, profileIds),
            eq(serviceOfferings.category, config.id),
            eq(serviceOfferings.status, "ACTIVE"),
            eq(serviceOfferings.isAvailable, true),
            isNull(serviceOfferings.deletedAt),
          ),
        )
        .orderBy(asc(serviceOfferings.sortOrder));

      for (const row of rateRows) {
        if (!rateByProfile.has(row.serviceProfileId)) {
          rateByProfile.set(row.serviceProfileId, {
            priceRate: row.priceRate != null ? String(row.priceRate) : null,
            pricingBasis: row.pricingBasis,
          });
        }
      }
    }

    type MarkerRow = {
      id: number;
      serviceProfileId: number;
      category: ServiceCategory;
      title: string;
      latitude: number;
      longitude: number;
      isAvailable: boolean;
      status: string;
      isLive: boolean;
      updatedAt: Date | null;
      distanceKm: number | null;
      coverUrl: string | null;
      slug: string | null;
      name: string | null;
      logoUrl: string | null;
      priceRate?: string | null;
      pricingBasis?: string | null;
      cityName?: string | null;
      /** @deprecated Prefer slug/name/logoUrl at top level */
      business: {
        name: string | null;
        slug: string | null;
        logoUrl: string | null;
      };
    };

    const cityIdByProfile = new Map(
      profileRows.map((row) => [row.serviceProfileId, row.cityId] as const),
    );

    const markerExtras = (serviceProfileId: number) => {
      const rate = rateByProfile.get(serviceProfileId);
      const cityId = cityIdByProfile.get(serviceProfileId) ?? null;
      const location = cityId != null ? cityLabels.get(cityId) : undefined;
      return {
        priceRate: rate?.priceRate ?? null,
        pricingBasis: rate?.pricingBasis ?? null,
        cityName: location?.cityName ?? null,
      };
    };

    const byProfile = new Map<number, MarkerRow>();

    for (const row of profileRows) {
      const rawLat = parseCoord(row.latitude);
      const rawLng = parseCoord(row.longitude);
      if (rawLat == null || rawLng == null) continue;
      const { latitude: lat, longitude: lng } = normalizeIranCoords(rawLat, rawLng);
      const distanceKm =
        query.lat != null && query.lng != null
          ? Math.round(haversineKm(query.lat, query.lng, lat, lng) * 10) / 10
          : null;
      const logoUrl = toPublicMediaUrl(row.logoPath);
      byProfile.set(row.serviceProfileId, {
        id: row.serviceProfileId,
        serviceProfileId: row.serviceProfileId,
        category: config.id,
        title: row.name,
        latitude: lat,
        longitude: lng,
        isAvailable: true,
        status: "STATIC",
        isLive: false,
        updatedAt: row.updatedAt ?? null,
        distanceKm,
        coverUrl: toPublicMediaUrl(row.coverPath ?? row.logoPath),
        slug: row.slug,
        name: row.name,
        logoUrl,
        ...markerExtras(row.serviceProfileId),
        business: {
          name: row.name,
          slug: row.slug,
          logoUrl,
        },
      });
    }

    // LIVE overlay: fresh AVAILABLE/BUSY presence prefers live coordinates for that profile.
    if (config.locationPolicy === "LIVE" && settings.liveMapEnabled) {
      const liveWhere = and(
        eq(servicePresence.category, config.id),
        inArray(servicePresence.status, ["AVAILABLE", "BUSY"]),
        gte(servicePresence.updatedAt, staleBefore),
        eq(serviceProfiles.status, "ACTIVE"),
        isNull(serviceProfiles.deletedAt),
        gte(serviceProfiles.trustLevel, SERVICE_TRUST_LEVEL.VERIFIED),
        eq(serviceProfiles.presenceSharingEnabled, true),
        minLat != null ? gte(servicePresence.latitude, String(minLat)) : undefined,
        maxLat != null ? sql`${servicePresence.latitude} <= ${String(maxLat)}` : undefined,
        minLng != null ? gte(servicePresence.longitude, String(minLng)) : undefined,
        maxLng != null ? sql`${servicePresence.longitude} <= ${String(maxLng)}` : undefined,
      );

      const liveRows = await this.db.instance
        .select({
          serviceProfileId: servicePresence.serviceProfileId,
          latitude: servicePresence.latitude,
          longitude: servicePresence.longitude,
          status: servicePresence.status,
          updatedAt: servicePresence.updatedAt,
          name: serviceProfiles.name,
          slug: serviceProfiles.slug,
          logoPath: serviceProfiles.logoPath,
          coverPath: serviceProfiles.coverPath,
        })
        .from(servicePresence)
        .innerJoin(serviceProfiles, eq(serviceProfiles.id, servicePresence.serviceProfileId))
        .where(liveWhere)
        .limit(query.limit);

      for (const row of liveRows) {
        const rawLat = parseCoord(row.latitude);
        const rawLng = parseCoord(row.longitude);
        if (rawLat == null || rawLng == null) continue;
        const { latitude: lat, longitude: lng } = normalizeIranCoords(rawLat, rawLng);
        const distanceKm =
          query.lat != null && query.lng != null
            ? Math.round(haversineKm(query.lat, query.lng, lat, lng) * 10) / 10
            : null;
        const logoUrl = toPublicMediaUrl(row.logoPath);
        byProfile.set(row.serviceProfileId, {
          id: row.serviceProfileId,
          serviceProfileId: row.serviceProfileId,
          category: config.id,
          title: row.name,
          latitude: lat,
          longitude: lng,
          isAvailable: row.status === "AVAILABLE",
          status: row.status,
          isLive: true,
          updatedAt: row.updatedAt ?? null,
          distanceKm,
          coverUrl: toPublicMediaUrl(row.coverPath ?? row.logoPath),
          slug: row.slug,
          name: row.name,
          logoUrl,
          ...markerExtras(row.serviceProfileId),
          business: {
            name: row.name,
            slug: row.slug,
            logoUrl,
          },
        });
      }
    }

    const markers = [...byProfile.values()].slice(0, query.limit);
    return {
      category: config,
      ttlSeconds: settings.presenceTtlSeconds,
      markers,
    };
  }
}

export const servicePresenceServiceInstance = new ServicePresenceService(dbServiceInstance);
