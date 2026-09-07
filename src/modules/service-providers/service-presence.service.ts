import { and, eq, gte, isNull, sql } from "drizzle-orm";

import {
  businessProfiles,
  serviceBusinessProfiles,
  serviceOfferings,
  servicePresence,
} from "@/config";
import { toDecimalString } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { businessServiceInstance } from "@modules/business/business.service";
import { platformSettingsServiceInstance } from "@modules/platform-settings/platform-settings.service";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";
import type { ServiceCategory, ServicePresenceStatus } from "@/config/schema/enums";
import type {
  ServiceMarkersQuerySchemaType,
  UpsertServicePresenceSchemaType,
} from "@modules/service-providers/service.dto";
import {
  bboxAround,
  encodeGeohash,
  haversineKm,
  parseCoord,
} from "@modules/service-providers/service-geo.utils";
import { resolveServiceCategoryParam, toPublicMediaUrl } from "@modules/service-providers/service.utils";
import { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";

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

  async upsert(userId: number, data: UpsertServicePresenceSchemaType) {
    const { parent, child } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    if (!child.presenceSharingEnabled) {
      throw new AppError("اشتراک موقعیت زنده برای این پروفایل فعال نیست.", 403);
    }

    const offering = await serviceOfferingServiceInstance.requireOwnedOffering(parent.id, data.offeringId);
    const config = getServiceCategoryConfig(offering.category);
    if (!config.supportsLivePresence || config.locationPolicy !== "LIVE") {
      throw new AppError("این دسته خدمات از موقعیت زنده پشتیبانی نمی‌کند.", 400);
    }
    if (offering.status !== "ACTIVE" || !offering.isAvailable) {
      throw new AppError("خدمت باید فعال و در دسترس باشد.", 400);
    }

    const [existing] = await this.db.instance
      .select()
      .from(servicePresence)
      .where(eq(servicePresence.offeringId, offering.id))
      .limit(1);

    const hasCoords = data.latitude != null && data.longitude != null;
    if (!hasCoords) {
      if (!existing) {
        throw new AppError("ابتدا یک موقعیت مکانی ارسال کنید.", 400);
      }
      await this.db.instance
        .update(servicePresence)
        .set({
          status: data.status,
          source: "MANUAL",
          updatedAt: new Date(),
        })
        .where(eq(servicePresence.id, existing.id));
      return {
        offeringId: offering.id,
        category: offering.category,
        latitude: parseCoord(existing.latitude)!,
        longitude: parseCoord(existing.longitude)!,
        status: data.status,
        geohash: existing.geohash,
        updatedAt: new Date(),
      };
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
    const values = {
      offeringId: offering.id,
      businessId: parent.id,
      category: offering.category,
      latitude: toDecimalString(latitude)!,
      longitude: toDecimalString(longitude)!,
      accuracyM: data.accuracyM != null ? toDecimalString(data.accuracyM) : null,
      heading: data.heading != null ? toDecimalString(data.heading) : null,
      speedKmh: data.speedKmh != null ? toDecimalString(data.speedKmh) : null,
      status: data.status,
      source: "APP" as const,
      geohash,
      updatedAt: new Date(),
    };

    if (existing) {
      await this.db.instance.update(servicePresence).set(values).where(eq(servicePresence.id, existing.id));
    } else {
      await this.db.instance.insert(servicePresence).values(values);
    }

    return {
      offeringId: offering.id,
      category: offering.category,
      latitude,
      longitude,
      status: data.status,
      geohash,
      updatedAt: new Date(),
    };
  }

  /**
   * Job lifecycle: snap pin to field coords (BUSY on start, AVAILABLE on complete, OFFLINE on cancel).
   * Bypasses rate limit; auto-enables presence sharing when starting a job.
   */
  async applyJobDrivenPresence(input: {
    offeringId: number;
    businessId: number;
    category: ServiceCategory;
    latitude: number;
    longitude: number;
    status: Extract<ServicePresenceStatus, "BUSY" | "AVAILABLE" | "OFFLINE">;
    autoEnableSharing?: boolean;
  }) {
    const config = getServiceCategoryConfig(input.category);
    if (!config.supportsLivePresence || config.locationPolicy !== "LIVE") {
      return null;
    }

    if (input.autoEnableSharing) {
      await this.db.instance
        .update(serviceBusinessProfiles)
        .set({ presenceSharingEnabled: true })
        .where(eq(serviceBusinessProfiles.businessId, input.businessId));
    }

    const geohash = encodeGeohash(input.latitude, input.longitude);
    const values = {
      offeringId: input.offeringId,
      businessId: input.businessId,
      category: input.category,
      latitude: toDecimalString(input.latitude)!,
      longitude: toDecimalString(input.longitude)!,
      accuracyM: null,
      heading: null,
      speedKmh: null,
      status: input.status,
      source: "MANUAL" as const,
      geohash,
      updatedAt: new Date(),
    };

    const [existing] = await this.db.instance
      .select({ id: servicePresence.id })
      .from(servicePresence)
      .where(eq(servicePresence.offeringId, input.offeringId))
      .limit(1);

    if (existing) {
      await this.db.instance.update(servicePresence).set(values).where(eq(servicePresence.id, existing.id));
    } else {
      await this.db.instance.insert(servicePresence).values(values);
    }

    return {
      offeringId: input.offeringId,
      status: input.status,
      latitude: input.latitude,
      longitude: input.longitude,
    };
  }

  async setSharing(userId: number, enabled: boolean) {
    const { parent } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    await this.db.instance
      .update(serviceBusinessProfiles)
      .set({ presenceSharingEnabled: enabled })
      .where(eq(serviceBusinessProfiles.businessId, parent.id));
    return { presenceSharingEnabled: enabled };
  }

  async setOffline(userId: number, offeringId: number) {
    const { parent } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    await serviceOfferingServiceInstance.requireOwnedOffering(parent.id, offeringId);
    await this.db.instance
      .update(servicePresence)
      .set({ status: "OFFLINE", source: "MANUAL", updatedAt: new Date() })
      .where(and(eq(servicePresence.offeringId, offeringId), eq(servicePresence.businessId, parent.id)));
    return { offeringId, status: "OFFLINE" as const };
  }

  async listMarkers(categoryParam: string, query: ServiceMarkersQuerySchemaType) {
    const config = resolveServiceCategoryParam(categoryParam);
    if (config.locationPolicy === "NONE") {
      return { category: config, ttlSeconds: DEFAULT_TTL_SECONDS, markers: [] as const };
    }

    const settings = await this.settings();
    if (!settings.liveMapEnabled && config.locationPolicy === "LIVE") {
      return { category: config, ttlSeconds: settings.presenceTtlSeconds, markers: [] as const };
    }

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

    if (config.locationPolicy === "LIVE") {
      const where = and(
        eq(servicePresence.category, config.id),
        eq(servicePresence.status, "AVAILABLE"),
        gte(servicePresence.updatedAt, staleBefore),
        eq(serviceOfferings.status, "ACTIVE"),
        eq(serviceOfferings.isAvailable, true),
        isNull(serviceOfferings.deletedAt),
        sql`${serviceOfferings.publishedAt} IS NOT NULL`,
        eq(businessProfiles.status, "ACTIVE"),
        isNull(businessProfiles.deletedAt),
        eq(serviceBusinessProfiles.status, "ACTIVE"),
        eq(serviceBusinessProfiles.presenceSharingEnabled, true),
        minLat != null ? gte(servicePresence.latitude, String(minLat)) : undefined,
        maxLat != null ? sql`${servicePresence.latitude} <= ${String(maxLat)}` : undefined,
        minLng != null ? gte(servicePresence.longitude, String(minLng)) : undefined,
        maxLng != null ? sql`${servicePresence.longitude} <= ${String(maxLng)}` : undefined,
      );

      const rows = await this.db.instance
        .select({
          id: serviceOfferings.id,
          businessId: serviceOfferings.businessId,
          title: serviceOfferings.title,
          category: serviceOfferings.category,
          pricingBasis: serviceOfferings.pricingBasis,
          priceRate: serviceOfferings.priceRate,
          priceNegotiable: serviceOfferings.priceNegotiable,
          isAvailable: serviceOfferings.isAvailable,
          latitude: servicePresence.latitude,
          longitude: servicePresence.longitude,
          status: servicePresence.status,
          updatedAt: servicePresence.updatedAt,
          businessName: serviceBusinessProfiles.name,
          businessSlug: businessProfiles.slug,
          logoPath: serviceBusinessProfiles.logoPath,
        })
        .from(servicePresence)
        .innerJoin(serviceOfferings, eq(serviceOfferings.id, servicePresence.offeringId))
        .innerJoin(businessProfiles, eq(businessProfiles.id, serviceOfferings.businessId))
        .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, serviceOfferings.businessId))
        .where(where)
        .limit(query.limit);

      const markers = rows.map((row) => {
        const lat = parseCoord(row.latitude)!;
        const lng = parseCoord(row.longitude)!;
        const distanceKm =
          query.lat != null && query.lng != null
            ? Math.round(haversineKm(query.lat, query.lng, lat, lng) * 10) / 10
            : null;
        return {
          id: row.id,
          businessId: row.businessId,
          category: row.category,
          title: row.title,
          latitude: lat,
          longitude: lng,
          priceRate: row.priceRate,
          pricingBasis: row.pricingBasis,
          priceNegotiable: row.priceNegotiable,
          isAvailable: row.isAvailable,
          status: row.status,
          updatedAt: row.updatedAt,
          distanceKm,
          business: {
            name: row.businessName,
            slug: row.businessSlug,
            logoUrl: toPublicMediaUrl(row.logoPath),
          },
        };
      });

      return { category: config, ttlSeconds: settings.presenceTtlSeconds, markers };
    }

    // STATIC: base pins
    const where = and(
      eq(serviceOfferings.category, config.id),
      eq(serviceOfferings.status, "ACTIVE"),
      eq(serviceOfferings.isAvailable, true),
      isNull(serviceOfferings.deletedAt),
      sql`${serviceOfferings.publishedAt} IS NOT NULL`,
      sql`${serviceOfferings.baseLatitude} IS NOT NULL`,
      sql`${serviceOfferings.baseLongitude} IS NOT NULL`,
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      eq(serviceBusinessProfiles.status, "ACTIVE"),
      minLat != null ? sql`${serviceOfferings.baseLatitude} >= ${String(minLat)}` : undefined,
      maxLat != null ? sql`${serviceOfferings.baseLatitude} <= ${String(maxLat)}` : undefined,
      minLng != null ? sql`${serviceOfferings.baseLongitude} >= ${String(minLng)}` : undefined,
      maxLng != null ? sql`${serviceOfferings.baseLongitude} <= ${String(maxLng)}` : undefined,
    );

    const rows = await this.db.instance
      .select({
        id: serviceOfferings.id,
        businessId: serviceOfferings.businessId,
        title: serviceOfferings.title,
        category: serviceOfferings.category,
        pricingBasis: serviceOfferings.pricingBasis,
        priceRate: serviceOfferings.priceRate,
        priceNegotiable: serviceOfferings.priceNegotiable,
        isAvailable: serviceOfferings.isAvailable,
        latitude: serviceOfferings.baseLatitude,
        longitude: serviceOfferings.baseLongitude,
        updatedAt: serviceOfferings.updatedAt,
        businessName: serviceBusinessProfiles.name,
        businessSlug: businessProfiles.slug,
        logoPath: serviceBusinessProfiles.logoPath,
      })
      .from(serviceOfferings)
      .innerJoin(businessProfiles, eq(businessProfiles.id, serviceOfferings.businessId))
      .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, serviceOfferings.businessId))
      .where(where)
      .limit(query.limit);

    const markers = rows.map((row) => {
      const lat = parseCoord(row.latitude)!;
      const lng = parseCoord(row.longitude)!;
      const distanceKm =
        query.lat != null && query.lng != null
          ? Math.round(haversineKm(query.lat, query.lng, lat, lng) * 10) / 10
          : null;
      return {
        id: row.id,
        businessId: row.businessId,
        category: row.category,
        title: row.title,
        latitude: lat,
        longitude: lng,
        priceRate: row.priceRate,
        pricingBasis: row.pricingBasis,
        priceNegotiable: row.priceNegotiable,
        isAvailable: row.isAvailable,
        status: "STATIC" as const,
        updatedAt: row.updatedAt,
        distanceKm,
        business: {
          name: row.businessName,
          slug: row.businessSlug,
          logoUrl: toPublicMediaUrl(row.logoPath),
        },
      };
    });

    return { category: config, ttlSeconds: settings.presenceTtlSeconds, markers };
  }
}

export const servicePresenceServiceInstance = new ServicePresenceService(dbServiceInstance);
