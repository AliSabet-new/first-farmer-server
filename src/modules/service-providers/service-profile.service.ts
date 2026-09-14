import { and, eq, isNull } from "drizzle-orm";

import { serviceProfiles } from "@/config";
import { ErrorDefinitions, parseStringArray, patchPayload, toDecimalString } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance } from "@modules/location";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";
import type { ServiceCategory } from "@/config/schema/enums";
import { toPublicMediaUrl } from "@modules/service-providers/service.utils";
import {
  normalizeGalleryPaths,
  toPublicUrl,
  toStoredPublicPath,
} from "@modules/business/business-child-media.utils";
import { videoServiceInstance } from "@modules/video";
import {
  assertNationalIdAvailableForUser,
  extractNationalIdFromPayload,
} from "@modules/business/national-id-uniqueness.utils";

export type ServiceProfileRow = typeof serviceProfiles.$inferSelect;

export type PatchServiceProfileMineInput = {
  status?: "ACTIVE" | "INACTIVE";
  name?: string;
  description?: string | null;
  contactPhone?: string | null;
  whatsappPhone?: string | null;
  websiteUrl?: string | null;
  instagramUrl?: string | null;
  telegramUrl?: string | null;
  categories?: ServiceCategory[];
  coverageProvinceIds?: number[];
  coverageNationwide?: boolean;
  coverageNotes?: string | null;
  defaultServiceRadiusKm?: number | null;
  presenceSharingEnabled?: boolean;
  yearsOfExperience?: number | null;
  interestTags?: string[];
  specialtyPayload?: Record<string, unknown>;
  cityId?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  logoPath?: string | null;
  coverPath?: string | null;
  galleryPaths?: string[];
  videoPublicId?: string | null;
};

export class ServiceProfileService {
  constructor(private readonly db: DBService) {}

  async findByOwner(ownerUserId: number): Promise<ServiceProfileRow | null> {
    const [row] = await this.db.instance
      .select()
      .from(serviceProfiles)
      .where(and(eq(serviceProfiles.ownerUserId, ownerUserId), isNull(serviceProfiles.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async findById(id: number): Promise<ServiceProfileRow | null> {
    const [row] = await this.db.instance
      .select()
      .from(serviceProfiles)
      .where(and(eq(serviceProfiles.id, id), isNull(serviceProfiles.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async findBySlug(slug: string): Promise<ServiceProfileRow | null> {
    const [row] = await this.db.instance
      .select()
      .from(serviceProfiles)
      .where(and(eq(serviceProfiles.slug, slug), isNull(serviceProfiles.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async requireActiveServiceProfile(ownerUserId: number): Promise<{ profile: ServiceProfileRow }> {
    const profile = await this.findByOwner(ownerUserId);
    if (!profile) {
      throw new AppError("پروفایل خدمات‌دهنده یافت نشد.", 404);
    }
    if (profile.status !== "ACTIVE") {
      throw new AppError("پروفایل خدمات‌دهنده فعال نیست.", 400);
    }
    return { profile };
  }

  async requireActiveById(id: number): Promise<ServiceProfileRow> {
    const profile = await this.findById(id);
    if (!profile || profile.status !== "ACTIVE") {
      throw new AppError("پروفایل خدمات‌دهنده فعال نیست.", 400);
    }
    return profile;
  }

  async serializePublic(profile: ServiceProfileRow) {
    const categories = parseStringArray(profile.categories) as ServiceCategory[];
    const logoPath = toStoredPublicPath(profile.logoPath);
    const coverPath = toStoredPublicPath(profile.coverPath);
    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      profile.cityId != null ? [profile.cityId] : [],
    );
    const location = profile.cityId != null ? labels.get(profile.cityId) : undefined;

    return {
      id: profile.id,
      serviceProfileId: profile.id,
      slug: profile.slug,
      name: profile.name,
      description: profile.description,
      trustLevel: profile.trustLevel,
      logoPath,
      logoUrl: toPublicMediaUrl(logoPath),
      coverUrl: toPublicMediaUrl(coverPath),
      categories,
      categoryMeta: categories.map((id) => getServiceCategoryConfig(id)),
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
      status: profile.status,
    };
  }

  async serializeMine(profile: ServiceProfileRow) {
    const galleryPaths = normalizeGalleryPaths(profile.galleryPaths);
    const logoPath = toStoredPublicPath(profile.logoPath);
    const coverPath = toStoredPublicPath(profile.coverPath);
    const video = await videoServiceInstance.getOptionalByPublicId(profile.videoPublicId);
    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      profile.cityId != null ? [profile.cityId] : [],
    );
    const location = profile.cityId != null ? labels.get(profile.cityId) : undefined;
    const categories = parseStringArray(profile.categories) as ServiceCategory[];
    const coverageProvinceIds = Array.isArray(profile.coverageProvinceIds)
      ? profile.coverageProvinceIds
      : parseStringArray(profile.coverageProvinceIds)
          .map(Number)
          .filter((n) => Number.isFinite(n));

    return {
      id: profile.id,
      serviceProfileId: profile.id,
      /** @deprecated Prefer serviceProfileId */
      businessId: profile.id,
      slug: profile.slug,
      status: profile.status,
      trustLevel: profile.trustLevel,
      categories,
      categoryMeta: categories.map((id) => {
        try {
          return getServiceCategoryConfig(id);
        } catch {
          return { id, slug: id.toLowerCase(), labelFa: id, locationPolicy: "STATIC" as const };
        }
      }),
      coverageProvinceIds,
      coverageNationwide: profile.coverageNationwide,
      coverageNotes: profile.coverageNotes ?? null,
      defaultServiceRadiusKm: profile.defaultServiceRadiusKm ?? null,
      presenceSharingEnabled: profile.presenceSharingEnabled,
      yearsOfExperience: profile.yearsOfExperience ?? null,
      interestTags: parseStringArray(profile.interestTags),
      specialtyPayload:
        profile.specialtyPayload && typeof profile.specialtyPayload === "object"
          ? profile.specialtyPayload
          : {},
      name: profile.name,
      description: profile.description ?? null,
      contactPhone: profile.contactPhone ?? null,
      whatsappPhone: profile.whatsappPhone ?? null,
      websiteUrl: profile.websiteUrl ?? null,
      instagramUrl: profile.instagramUrl ?? null,
      telegramUrl: profile.telegramUrl ?? null,
      logoPath,
      coverPath,
      logoUrl: toPublicUrl(logoPath),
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
      provinceId: profile.provinceId ?? null,
      cityId: profile.cityId ?? null,
      latitude: profile.latitude ?? null,
      longitude: profile.longitude ?? null,
      address: profile.address ?? null,
      addressLine: profile.address ?? null,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      locationLabel: location?.label ?? null,
      publishedAt: profile.publishedAt,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    };
  }

  /** Lightweight shape for business getMine embedding. */
  async serializeLight(profile: ServiceProfileRow) {
    return {
      id: profile.id,
      slug: profile.slug,
      name: profile.name,
      categories: parseStringArray(profile.categories) as ServiceCategory[],
      status: profile.status,
    };
  }

  async patchMine(ownerUserId: number, data: PatchServiceProfileMineInput) {
    const profile = await this.findByOwner(ownerUserId);
    if (!profile) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (profile.status === "INACTIVE" && data.status !== "ACTIVE") {
      throw new AppError("پروفایل خدمات‌دهنده غیرفعال است.", 403);
    }

    const payload: Record<string, unknown> = {};
    if (data.status !== undefined) payload.status = data.status;
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.description !== undefined) {
      const trimmed = data.description?.trim() ?? "";
      if (trimmed.length < 10) {
        throw new AppError("معرفی خدمات باید حداقل ۱۰ کاراکتر باشد.", 400);
      }
      payload.description = trimmed;
    }
    if (data.contactPhone !== undefined) payload.contactPhone = data.contactPhone;
    if (data.whatsappPhone !== undefined) payload.whatsappPhone = data.whatsappPhone;
    if (data.websiteUrl !== undefined) payload.websiteUrl = data.websiteUrl;
    if (data.instagramUrl !== undefined) payload.instagramUrl = data.instagramUrl;
    if (data.telegramUrl !== undefined) payload.telegramUrl = data.telegramUrl;
    if (data.categories !== undefined) payload.categories = data.categories;
    if (data.coverageProvinceIds !== undefined) payload.coverageProvinceIds = data.coverageProvinceIds;
    if (data.coverageNationwide !== undefined) payload.coverageNationwide = data.coverageNationwide;
    if (data.coverageNotes !== undefined) payload.coverageNotes = data.coverageNotes?.trim() || null;
    if (data.defaultServiceRadiusKm !== undefined) {
      payload.defaultServiceRadiusKm = data.defaultServiceRadiusKm;
    }
    if (data.presenceSharingEnabled !== undefined) {
      payload.presenceSharingEnabled = data.presenceSharingEnabled;
    }
    if (data.yearsOfExperience !== undefined) payload.yearsOfExperience = data.yearsOfExperience;
    if (data.interestTags !== undefined) payload.interestTags = data.interestTags;
    if (data.specialtyPayload !== undefined) {
      payload.specialtyPayload = data.specialtyPayload;
      const nationalId = extractNationalIdFromPayload(data.specialtyPayload);
      if (nationalId) {
        await assertNationalIdAvailableForUser(this.db.instance, nationalId, ownerUserId, {
          excludeServiceProfileId: profile.id,
        });
        payload.nationalId = nationalId;
      }
    }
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
    if (data.latitude !== undefined) {
      if (data.latitude == null) throw new AppError("موقعیت روی نقشه الزامی است.", 400);
      payload.latitude = toDecimalString(data.latitude);
    }
    if (data.longitude !== undefined) {
      if (data.longitude == null) throw new AppError("موقعیت روی نقشه الزامی است.", 400);
      payload.longitude = toDecimalString(data.longitude);
    }
    if (data.address !== undefined) {
      const trimmed = data.address?.trim() ?? "";
      if (!trimmed) throw new AppError("آدرس دقیق محل فعالیت الزامی است.", 400);
      payload.address = trimmed;
    }
    if (data.logoPath !== undefined) payload.logoPath = toStoredPublicPath(data.logoPath);
    if (data.coverPath !== undefined) payload.coverPath = toStoredPublicPath(data.coverPath);
    if (data.galleryPaths !== undefined) {
      payload.galleryPaths = data.galleryPaths
        .map((path) => toStoredPublicPath(path))
        .filter((path): path is string => Boolean(path));
    }
    if (data.videoPublicId !== undefined) payload.videoPublicId = data.videoPublicId || null;

    const cleaned = patchPayload(payload);
    if (Object.keys(cleaned).length > 0) {
      await this.db.instance
        .update(serviceProfiles)
        .set(cleaned)
        .where(eq(serviceProfiles.id, profile.id));
    }

    const updated = await this.findByOwner(ownerUserId);
    if (!updated) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.serializeMine(updated);
  }
}

export const serviceProfileServiceInstance = new ServiceProfileService(dbServiceInstance);
