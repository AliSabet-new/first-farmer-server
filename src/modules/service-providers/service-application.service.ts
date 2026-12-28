import { and, count, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";

import { auditLogs, serviceApplications, serviceProfiles, users } from "@/config";
import { ErrorDefinitions, patchPayload, parseStringArray, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { slugify } from "@/common/utils/slug";
import { persianLike } from "@/common/utils/persian-search.utils";
import { normalizeIranPhone } from "@/common/utils/phone";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance, type ResolvedCity } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { resolveOrCreateListingOwner } from "@modules/admin/listings/admin-listing-owner.utils";
import {
  childMediaColumnsFromApplication,
  normalizeGalleryPaths,
  toPublicUrl,
  toStoredPublicPath,
} from "@modules/business/business-child-media.utils";
import {
  assertNationalIdAvailableForUser,
  extractNationalIdFromPayload,
  extractRegistrationIdentity,
  grantRegistrationTrust,
} from "@modules/business/national-id-uniqueness.utils";
import { SERVICE_TRUST_LEVEL } from "@modules/service-providers/service-trust.constants";
import {
  coerceKindPayloadRaw,
  ServiceKindPayloadSchema,
  type ServiceKindPayload,
} from "@modules/business/business-kind.registry";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";
import type { ServiceCategory } from "@/config/schema/enums";
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";
import type {
  AdminProvisionServiceSchemaType,
  AdminReviewServiceApplicationSchemaType,
  AdminServiceApplicationListQuerySchemaType,
  AdminServiceByPhoneQuerySchemaType,
  CreateServiceApplicationSchemaType,
  ServiceApplicationMineQuerySchemaType,
  UpdateServiceApplicationSchemaType,
} from "@modules/service-providers/service-application.dto";

function mysqlAffectedRows(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  if (!header || typeof header !== "object") return 0;
  const row = header as { affectedRows?: number; rowsAffected?: number };
  return Number(row.affectedRows ?? row.rowsAffected ?? 0);
}

function parseNumberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item) && item > 0);
}

const CATEGORY_KEYS = new Set(["DRONE", "COMBINE", "LAB", "GREENHOUSE"]);

function isKeyedSpecialtyPayload(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value as Record<string, unknown>);
  return keys.length > 0 && keys.every((key) => CATEGORY_KEYS.has(key));
}

function nestInitialSpecialtyPayload(
  specialty: Record<string, unknown>,
  categories: string[],
): Record<string, unknown> {
  if (isKeyedSpecialtyPayload(specialty)) return specialty;
  const primary = categories[0];
  if (!primary) return specialty;
  return { [primary]: specialty };
}

function mergeCategorySpecialtyPayload(
  existingRaw: unknown,
  existingCategories: string[],
  incoming: Record<string, unknown>,
  incomingCategories: string[],
): Record<string, unknown> {
  const existing =
    existingRaw && typeof existingRaw === "object" && !Array.isArray(existingRaw)
      ? (existingRaw as Record<string, unknown>)
      : {};

  let keyed: Record<string, unknown>;
  if (isKeyedSpecialtyPayload(existing)) {
    keyed = { ...existing };
  } else if (Object.keys(existing).length > 0) {
    const primary = existingCategories[0] ?? "DRONE";
    keyed = { [primary]: existing };
  } else {
    keyed = {};
  }

  if (isKeyedSpecialtyPayload(incoming)) {
    return { ...keyed, ...incoming };
  }

  for (const category of incomingCategories) {
    keyed[category] = incoming;
  }
  return keyed;
}

const OPEN_APPLICATION_STATUSES = ["DRAFT", "PENDING", "CHANGES_REQUESTED"] as const;

type ApplicationRow = typeof serviceApplications.$inferSelect;

function serializeApplication<T extends ApplicationRow>(row: T) {
  const galleryPaths = parseStringArray(row.galleryPaths)
    .map((path) => toStoredPublicPath(path))
    .filter((path): path is string => Boolean(path));
  const logoPath = toStoredPublicPath(row.logoPath);
  const coverPath = toStoredPublicPath(row.coverPath);
  const serviceProfileId = row.serviceProfileId ?? null;
  return {
    ...row,
    kind: "SERVICE" as const,
    serviceProfileId,
    /** Temporary alias while clients still read businessProfileId / businessId. */
    businessProfileId: serviceProfileId,
    businessId: serviceProfileId,
    logoPath,
    coverPath,
    logoUrl: toPublicUrl(logoPath),
    galleryPaths,
    media: {
      gallery: galleryPaths.map((path) => ({ path, url: toPublicUrl(path)! })),
      galleryUrls: galleryPaths.map((path) => toPublicUrl(path)!),
    },
    kindPayload: coerceKindPayloadRaw(row.kindPayload) as T["kindPayload"],
  };
}

function parseServicePayload(raw: unknown): ServiceKindPayload {
  return ServiceKindPayloadSchema.parse(coerceKindPayloadRaw(raw));
}

/** LIVE categories share presence by default; providers toggle off from profile later. */
function initialPresenceSharingEnabled(categories: readonly string[]): boolean {
  return categories.some((id) => {
    try {
      return getServiceCategoryConfig(id as ServiceCategory).supportsLivePresence;
    } catch {
      return false;
    }
  });
}

export class ServiceApplicationService {
  constructor(private readonly db: DBService) {}

  async create(userId: number, data: CreateServiceApplicationSchemaType) {
    const kindPayload = parseServicePayload(data.kindPayload);
    await this.assertCanApply(userId, { categories: kindPayload.categories });
    const city = data.cityId != null ? await this.requireCity(data.cityId) : null;
    this.assertHomeLocation(kindPayload, {
      latitude: data.latitude,
      longitude: data.longitude,
      address: data.address,
      description: data.description,
    });

    const [inserted] = await this.db.instance
      .insert(serviceApplications)
      .values({
        userId,
        status: "DRAFT",
        ...this.introColumns(data, city),
        kindPayload,
      })
      .$returningId();

    return this.getMine(userId, inserted.id);
  }

  async update(userId: number, id: number, data: UpdateServiceApplicationSchemaType) {
    const existing = await this.requireOwned(userId, id);
    if (existing.status === "APPROVED") {
      throw new AppError("درخواست تأییدشده قابل ویرایش نیست.", 409);
    }
    if (existing.status === "PENDING") {
      throw new AppError("درخواست در حال بررسی است. منتظر نتیجه بمانید یا صبر کنید تا وضعیت تغییر کند.", 409);
    }

    let cityId = existing.cityId;
    let provinceId = existing.provinceId;
    if (data.cityId !== undefined) {
      if (data.cityId == null) {
        cityId = null;
        provinceId = null;
      } else {
        const city = await this.requireCity(data.cityId);
        cityId = city.cityId;
        provinceId = city.provinceId;
      }
    }

    const kindPayload =
      data.kindPayload !== undefined
        ? parseServicePayload(data.kindPayload)
        : undefined;

    await this.assertCanApply(userId, {
      exceptId: existing.id,
      categories: (kindPayload ?? parseServicePayload(existing.kindPayload)).categories,
    });

    this.assertHomeLocation(kindPayload ?? parseServicePayload(existing.kindPayload), {
      latitude: data.latitude !== undefined ? data.latitude : existing.latitude,
      longitude: data.longitude !== undefined ? data.longitude : existing.longitude,
      address: data.address !== undefined ? data.address : existing.address,
      description: data.description !== undefined ? data.description : existing.description,
    });

    const payload = patchPayload({
      displayName: data.displayName,
      description: data.description,
      contactPhone: data.contactPhone,
      whatsappPhone: data.whatsappPhone,
      websiteUrl: data.websiteUrl,
      instagramUrl: data.instagramUrl,
      telegramUrl: data.telegramUrl,
      cityId,
      provinceId,
      latitude: data.latitude !== undefined ? String(data.latitude) : undefined,
      longitude: data.longitude !== undefined ? String(data.longitude) : undefined,
      address: data.address,
      logoPath: data.logoPath,
      coverPath: data.coverPath,
      galleryPaths: data.galleryPaths,
      videoPublicId: data.videoPublicId,
      kindPayload,
      status: existing.status === "REJECTED" ? ("DRAFT" as const) : undefined,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(serviceApplications).set(payload).where(eq(serviceApplications.id, id));
    }

    return this.getMine(userId, id);
  }

  async submit(userId: number, id: number) {
    const existing = await this.requireOwned(userId, id);
    if (existing.status === "APPROVED" || existing.status === "PENDING") {
      throw new AppError("این درخواست قبلاً ارسال شده است.", 409);
    }

    const kindPayload = parseServicePayload(existing.kindPayload);
    await this.assertCanApply(userId, {
      exceptId: existing.id,
      categories: kindPayload.categories,
    });
    this.assertHomeLocation(kindPayload, {
      latitude: existing.latitude,
      longitude: existing.longitude,
      address: existing.address,
      description: existing.description,
    });
    if (!toStoredPublicPath(existing.logoPath)) {
      throw new AppError("لوگو الزامی است.", 400);
    }

    const registrationIdentity = extractRegistrationIdentity(kindPayload);
    if (!registrationIdentity) {
      throw new AppError("احراز هویت با کد ملی الزامی است.", 400);
    }
    const { identityServiceInstance } = await import("@modules/identity");
    await identityServiceInstance.assertNationalIdMatchesUserPhone(
      userId,
      registrationIdentity.nationalId,
    );

    await this.db.instance
      .update(serviceApplications)
      .set({
        status: "PENDING",
        termsAcceptedAt: existing.termsAcceptedAt ?? new Date(),
        rejectReason: null,
      })
      .where(eq(serviceApplications.id, id));

    return this.getMine(userId, id);
  }

  async listMine(userId: number, query: ServiceApplicationMineQuerySchemaType) {
    const { page, limit, status } = query;
    const where = and(
      eq(serviceApplications.userId, userId),
      isNull(serviceApplications.deletedAt),
      status ? eq(serviceApplications.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(serviceApplications)
        .where(where)
        .orderBy(desc(serviceApplications.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(serviceApplications).where(where),
    ]);

    return {
      data: rows.map((row) => serializeApplication(row)),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getMine(userId: number, id: number) {
    return serializeApplication(await this.requireOwned(userId, id));
  }

  async deleteRejectedApplication(userId: number, id: number) {
    const existing = await this.requireOwned(userId, id);
    if (existing.status !== "REJECTED") {
      throw new AppError("فقط درخواست ردشده قابل حذف است.", 409);
    }

    const result = await this.db.instance
      .update(serviceApplications)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(serviceApplications.id, id),
          eq(serviceApplications.userId, userId),
          eq(serviceApplications.status, "REJECTED"),
          isNull(serviceApplications.deletedAt),
        ),
      );

    if (mysqlAffectedRows(result) === 0) {
      throw new AppError("این درخواست دیگر قابل حذف نیست.", 409);
    }

    return { id };
  }

  async adminGet(id: number) {
    const [row] = await this.db.instance
      .select({
        application: serviceApplications,
        userPhone: users.phone,
      })
      .from(serviceApplications)
      .leftJoin(users, eq(users.id, serviceApplications.userId))
      .where(and(eq(serviceApplications.id, id), isNull(serviceApplications.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return {
      ...serializeApplication(row.application),
      userPhone: row.userPhone ?? null,
    };
  }

  async adminCheckShahkar(id: number) {
    const detail = await this.adminGet(id);
    const identity = extractRegistrationIdentity(detail.kindPayload);
    if (!identity?.nationalId) {
      throw new AppError("کد ملی در درخواست ثبت نشده است.", 400);
    }
    if (!detail.userPhone) {
      throw new AppError("شماره موبایل حساب متقاضی یافت نشد.", 400);
    }
    const { identityServiceInstance } = await import("@modules/identity");
    return identityServiceInstance.checkShahkarForUser(
      detail.userId,
      {
        nationalId: identity.nationalId,
        mobile: detail.userPhone,
      },
      { requireMatch: false },
    );
  }

  async adminUpdate(id: number, data: UpdateServiceApplicationSchemaType) {
    const [existing] = await this.db.instance
      .select()
      .from(serviceApplications)
      .where(and(eq(serviceApplications.id, id), isNull(serviceApplications.deletedAt)))
      .limit(1);
    if (!existing) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    let cityId = existing.cityId;
    let provinceId = existing.provinceId;
    if (data.cityId !== undefined) {
      if (data.cityId == null) {
        cityId = null;
        provinceId = null;
      } else {
        const city = await this.requireCity(data.cityId);
        cityId = city.cityId;
        provinceId = city.provinceId;
      }
    }

    const kindPayload =
      data.kindPayload !== undefined ? parseServicePayload(data.kindPayload) : undefined;

    const nextDescription =
      data.description !== undefined ? data.description : existing.description;
    const nextAddress = data.address !== undefined ? data.address : existing.address;
    const nextLatitude =
      data.latitude !== undefined
        ? toDecimalString(data.latitude)
        : existing.latitude != null
          ? String(existing.latitude)
          : null;
    const nextLongitude =
      data.longitude !== undefined
        ? toDecimalString(data.longitude)
        : existing.longitude != null
          ? String(existing.longitude)
          : null;

    this.assertHomeLocation(kindPayload ?? parseServicePayload(existing.kindPayload), {
      latitude: nextLatitude,
      longitude: nextLongitude,
      address: nextAddress,
      description: nextDescription,
    });

    const nextLogoPath =
      data.logoPath !== undefined ? toStoredPublicPath(data.logoPath) : undefined;
    if (data.logoPath !== undefined && !nextLogoPath) {
      throw new AppError("لوگو الزامی است.", 400);
    }

    const payload = patchPayload({
      displayName: data.displayName,
      description: data.description,
      contactPhone: data.contactPhone,
      whatsappPhone: data.whatsappPhone,
      websiteUrl: data.websiteUrl,
      instagramUrl: data.instagramUrl,
      telegramUrl: data.telegramUrl,
      cityId,
      provinceId,
      latitude: data.latitude !== undefined ? String(data.latitude) : undefined,
      longitude: data.longitude !== undefined ? String(data.longitude) : undefined,
      address: data.address,
      logoPath: nextLogoPath,
      coverPath: data.coverPath !== undefined ? toStoredPublicPath(data.coverPath) : undefined,
      galleryPaths:
        data.galleryPaths !== undefined
          ? data.galleryPaths
              .map((path) => toStoredPublicPath(path))
              .filter((path): path is string => Boolean(path))
          : undefined,
      videoPublicId: data.videoPublicId,
      kindPayload,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(serviceApplications).set(payload).where(eq(serviceApplications.id, id));
    }

    if (existing.status === "APPROVED" && existing.serviceProfileId != null) {
      if (nextLatitude == null || nextLongitude == null || !nextDescription?.trim() || !nextAddress?.trim()) {
        throw new AppError("موقعیت روی نقشه و آدرس محل فعالیت الزامی است.", 400);
      }
      const resolvedPayload =
        kindPayload ?? parseServicePayload(coerceKindPayloadRaw(existing.kindPayload));
      await this.syncApprovedProfile(existing.serviceProfileId, {
        displayName: data.displayName ?? existing.displayName,
        description: nextDescription,
        contactPhone: data.contactPhone ?? existing.contactPhone,
        whatsappPhone: data.whatsappPhone !== undefined ? data.whatsappPhone : existing.whatsappPhone,
        websiteUrl: data.websiteUrl !== undefined ? data.websiteUrl : existing.websiteUrl,
        instagramUrl: data.instagramUrl !== undefined ? data.instagramUrl : existing.instagramUrl,
        telegramUrl: data.telegramUrl !== undefined ? data.telegramUrl : existing.telegramUrl,
        cityId,
        provinceId,
        latitude: nextLatitude,
        longitude: nextLongitude,
        address: nextAddress,
        logoPath:
          data.logoPath !== undefined ? toStoredPublicPath(data.logoPath) : existing.logoPath,
        coverPath:
          data.coverPath !== undefined ? toStoredPublicPath(data.coverPath) : existing.coverPath,
        galleryPaths:
          data.galleryPaths !== undefined
            ? data.galleryPaths
                .map((path) => toStoredPublicPath(path))
                .filter((path): path is string => Boolean(path))
            : normalizeGalleryPaths(existing.galleryPaths),
        videoPublicId:
          data.videoPublicId !== undefined ? data.videoPublicId : existing.videoPublicId,
        kindPayload: resolvedPayload,
      });
    }

    return this.adminGet(id);
  }

  async adminList(query: AdminServiceApplicationListQuerySchemaType) {
    const { page, limit, status, search } = query;
    const needle = search?.trim();
    const where = and(
      isNull(serviceApplications.deletedAt),
      status ? eq(serviceApplications.status, status) : undefined,
      needle
        ? or(
            persianLike(serviceApplications.displayName, needle),
            like(serviceApplications.contactPhone, `%${needle}%`),
            like(users.phone, `%${needle}%`),
          )
        : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({ application: serviceApplications, ownerPhone: users.phone })
        .from(serviceApplications)
        .leftJoin(users, eq(users.id, serviceApplications.userId))
        .where(where)
        .orderBy(desc(serviceApplications.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(serviceApplications)
        .leftJoin(users, eq(users.id, serviceApplications.userId))
        .where(where),
    ]);

    const cityIds = [
      ...new Set(
        rows
          .map((row) => row.application.cityId)
          .filter((id): id is number => id != null && id > 0),
      ),
    ];
    const labels = await locationServiceInstance.getLabelsByCityIds(this.db.instance, cityIds);

    return {
      data: rows.map((row) => {
        const location =
          row.application.cityId != null ? labels.get(row.application.cityId) : undefined;
        return {
          ...serializeApplication(row.application),
          ownerPhone: row.ownerPhone,
          cityName: location?.cityName ?? null,
          provinceName: location?.provinceName ?? null,
          locationLabel: location?.label ?? null,
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async adminLookupByPhone(query: AdminServiceByPhoneQuerySchemaType) {
    const phone = normalizeIranPhone(query.phone);
    const [user] = await this.db.instance
      .select({
        id: users.id,
        phone: users.phone,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(users)
      .where(and(eq(users.phone, phone), isNull(users.deletedAt)))
      .limit(1);

    if (!user) {
      return { user: null, serviceProfile: null, child: null };
    }

    const serviceProfile = await serviceProfileServiceInstance.findByOwner(user.id);
    return { user, serviceProfile, child: serviceProfile };
  }

  async adminProvisionByPhone(adminUserId: number, data: AdminProvisionServiceSchemaType) {
    const phone = normalizeIranPhone(data.ownerPhone);
    const userId = await resolveOrCreateListingOwner(this.db.instance, {
      ownerPhone: phone,
      ownerFirstName: data.ownerFirstName,
      ownerLastName: data.ownerLastName,
    });

    const city = data.cityId != null ? await this.requireCity(data.cityId) : null;
    const kindPayload = { ...parseServicePayload(data.kindPayload), adminUnlocked: true as const };
    await this.assertCanApply(userId, { categories: kindPayload.categories });
    this.assertHomeLocation(kindPayload, {
      latitude: data.latitude,
      longitude: data.longitude,
      address: data.address,
      description: data.description,
    });
    const contactPhone = data.contactPhone ? normalizeIranPhone(data.contactPhone) : phone;

    const [inserted] = await this.db.instance
      .insert(serviceApplications)
      .values({
        userId,
        status: "PENDING",
        termsAcceptedAt: new Date(),
        ...this.introColumns(
          {
            ...data,
            contactPhone,
            galleryPaths: data.galleryPaths ?? [],
          },
          city,
        ),
        kindPayload,
      })
      .$returningId();

    return this.approve(adminUserId, inserted.id);
  }

  async adminReview(adminUserId: number, id: number, data: AdminReviewServiceApplicationSchemaType) {
    if (data.action === "APPROVE") {
      return this.approve(adminUserId, id);
    }

    const updated = await this.db.instance
      .update(serviceApplications)
      .set({
        status: data.action === "REJECT" ? "REJECTED" : "CHANGES_REQUESTED",
        rejectReason: data.reason ?? null,
        reviewedBy: adminUserId,
        reviewedAt: new Date(),
      })
      .where(and(eq(serviceApplications.id, id), eq(serviceApplications.status, "PENDING")));

    if (mysqlAffectedRows(updated) === 0) {
      throw new AppError("این درخواست در انتظار بررسی نیست.", 409);
    }

    const [row] = await this.db.instance
      .select()
      .from(serviceApplications)
      .where(eq(serviceApplications.id, id))
      .limit(1);
    if (row) {
      await notificationServiceInstance.createForUser(row.userId, {
        type: "SERVICE_APPLICATION",
        title: data.action === "REJECT" ? "درخواست خدمات‌دهنده رد شد" : "نیاز به اصلاح درخواست خدمات‌دهنده",
        message: data.reason ?? "",
        actionUrl: "/profile/service",
        metadata: { applicationId: id, action: data.action },
      });
    }

    return row ? serializeApplication(row) : row;
  }

  async approve(adminUserId: number, id: number) {
    const [pendingApp] = await this.db.instance
      .select()
      .from(serviceApplications)
      .where(
        and(
          eq(serviceApplications.id, id),
          eq(serviceApplications.status, "PENDING"),
          isNull(serviceApplications.deletedAt),
        ),
      )
      .limit(1);

    if (!pendingApp) throw new AppError("این درخواست در انتظار بررسی نیست.", 409);

    if (!toStoredPublicPath(pendingApp.logoPath)) {
      throw new AppError("لوگو الزامی است.", 400);
    }

    const pendingPayload = parseServicePayload(pendingApp.kindPayload);
    const pendingIdentity = extractRegistrationIdentity(pendingPayload);
    const pendingNationalId =
      pendingIdentity?.nationalId ??
      extractNationalIdFromPayload(pendingPayload.specialtyPayload);
    if (pendingNationalId) {
      await assertNationalIdAvailableForUser(
        this.db.instance,
        pendingNationalId,
        pendingApp.userId,
      );
    }

    const result = await this.db.instance.transaction(async (tx) => {
      const [application] = await tx
        .select()
        .from(serviceApplications)
        .where(
          and(
            eq(serviceApplications.id, id),
            eq(serviceApplications.status, "PENDING"),
            isNull(serviceApplications.deletedAt),
          ),
        )
        .limit(1);

      if (!application) throw new AppError("این درخواست در انتظار بررسی نیست.", 409);

      const kindPayload = parseServicePayload(application.kindPayload);
      const registrationIdentity = extractRegistrationIdentity(kindPayload);
      const nationalId =
        registrationIdentity?.nationalId ??
        extractNationalIdFromPayload(kindPayload.specialtyPayload);
      this.assertHomeLocation(kindPayload, {
        latitude: application.latitude,
        longitude: application.longitude,
        address: application.address,
        description: application.description,
      });

      const existingProfile = await serviceProfileServiceInstance.findByOwner(application.userId);
      if (existingProfile) {
        const existingCategories = parseStringArray(existingProfile.categories);
        const overlap = kindPayload.categories.filter((cat) =>
          existingCategories.includes(String(cat)),
        );
        if (overlap.length > 0) {
          throw new AppError(
            `دسته ${overlap.join("، ")} قبلاً روی پروفایل خدمات‌دهنده فعال است.`,
            409,
          );
        }

        const mergedCategories = [...new Set([...existingCategories, ...kindPayload.categories])];
        const mergedSpecialty = mergeCategorySpecialtyPayload(
          existingProfile.specialtyPayload,
          existingCategories,
          kindPayload.specialtyPayload ?? {},
          kindPayload.categories,
        );
        const mergedCoverage = [
          ...new Set([
            ...parseNumberArray(existingProfile.coverageProvinceIds),
            ...kindPayload.coverageProvinceIds,
          ]),
        ];
        const media = childMediaColumnsFromApplication(application);

        await tx
          .update(serviceProfiles)
          .set({
            categories: mergedCategories,
            coverageProvinceIds: mergedCoverage,
            coverageNationwide:
              Boolean(existingProfile.coverageNationwide) || kindPayload.coverageNationwide,
            coverageNotes: kindPayload.coverageNotes ?? existingProfile.coverageNotes,
            defaultServiceRadiusKm:
              kindPayload.defaultServiceRadiusKm ?? existingProfile.defaultServiceRadiusKm,
            yearsOfExperience:
              kindPayload.yearsOfExperience ?? existingProfile.yearsOfExperience,
            interestTags: [
              ...new Set([
                ...parseStringArray(existingProfile.interestTags),
                ...kindPayload.interestTags,
              ]),
            ],
            specialtyPayload: mergedSpecialty,
            ...(nationalId ? { nationalId } : {}),
            ...media,
          })
          .where(
            and(eq(serviceProfiles.id, existingProfile.id), isNull(serviceProfiles.deletedAt)),
          );

        const stamp = await tx
          .update(serviceApplications)
          .set({
            status: "APPROVED",
            serviceProfileId: existingProfile.id,
            reviewedBy: adminUserId,
            reviewedAt: new Date(),
            rejectReason: null,
          })
          .where(and(eq(serviceApplications.id, id), eq(serviceApplications.status, "PENDING")));

        if (mysqlAffectedRows(stamp) === 0) {
          throw new AppError("این درخواست در انتظار بررسی نیست.", 409);
        }

        if (registrationIdentity) {
          await grantRegistrationTrust(tx, {
            domain: "SERVICE",
            profileId: existingProfile.id,
            userId: application.userId,
            reviewerId: adminUserId,
            identity: registrationIdentity,
          });
        } else if (kindPayload.adminUnlocked) {
          await tx
            .update(serviceProfiles)
            .set({ trustLevel: SERVICE_TRUST_LEVEL.VERIFIED })
            .where(eq(serviceProfiles.id, existingProfile.id));
        }

        const [updatedApp] = await tx
          .select()
          .from(serviceApplications)
          .where(eq(serviceApplications.id, id))
          .limit(1);

        return { application: updatedApp!, serviceProfileId: existingProfile.id, merged: true as const };
      }

      const slug = await this.allocateSlug(tx, application.displayName);
      const media = childMediaColumnsFromApplication(application);

      const [inserted] = await tx
        .insert(serviceProfiles)
        .values({
          ownerUserId: application.userId,
          slug,
          name: application.displayName.trim(),
          description: application.description.trim(),
          contactPhone: application.contactPhone,
          whatsappPhone: application.whatsappPhone,
          websiteUrl: application.websiteUrl,
          instagramUrl: application.instagramUrl,
          telegramUrl: application.telegramUrl,
          status: "ACTIVE",
          trustLevel: 1,
          nationalId: nationalId ?? null,
          categories: kindPayload.categories,
          coverageProvinceIds: kindPayload.coverageProvinceIds,
          coverageNationwide: kindPayload.coverageNationwide,
          coverageNotes: kindPayload.coverageNotes ?? null,
          defaultServiceRadiusKm: kindPayload.defaultServiceRadiusKm ?? null,
          presenceSharingEnabled: initialPresenceSharingEnabled(kindPayload.categories),
          provinceId: application.provinceId,
          cityId: application.cityId,
          latitude: application.latitude,
          longitude: application.longitude,
          address: (application.address ?? "").trim(),
          yearsOfExperience: kindPayload.yearsOfExperience ?? null,
          interestTags: kindPayload.interestTags,
          specialtyPayload: nestInitialSpecialtyPayload(
            kindPayload.specialtyPayload ?? {},
            kindPayload.categories,
          ),
          ...media,
          publishedAt: new Date(),
        })
        .$returningId();

      const stamp = await tx
        .update(serviceApplications)
        .set({
          status: "APPROVED",
          serviceProfileId: inserted.id,
          reviewedBy: adminUserId,
          reviewedAt: new Date(),
          rejectReason: null,
        })
        .where(and(eq(serviceApplications.id, id), eq(serviceApplications.status, "PENDING")));

      if (mysqlAffectedRows(stamp) === 0) {
        throw new AppError("این درخواست در انتظار بررسی نیست.", 409);
      }

      if (registrationIdentity) {
        await grantRegistrationTrust(tx, {
          domain: "SERVICE",
          profileId: inserted.id,
          userId: application.userId,
          reviewerId: adminUserId,
          identity: registrationIdentity,
        });
      } else if (kindPayload.adminUnlocked) {
        await tx
          .update(serviceProfiles)
          .set({ trustLevel: SERVICE_TRUST_LEVEL.VERIFIED })
          .where(eq(serviceProfiles.id, inserted.id));
      }

      await tx
        .update(users)
        .set({ role: "SERVICE_PROVIDER" })
        .where(
          and(
            eq(users.id, application.userId),
            inArray(users.role, ["CUSTOMER", "VERIFIED_CUSTOMER"]),
          ),
        );

      const [updatedApp] = await tx
        .select()
        .from(serviceApplications)
        .where(eq(serviceApplications.id, id))
        .limit(1);

      return { application: updatedApp!, serviceProfileId: inserted.id, merged: false as const };
    });

    await this.writeAudit(adminUserId, "SERVICE_APPLICATION_REVIEW", "SERVICE_PROFILE", result.serviceProfileId, {
      applicationId: id,
      action: "APPROVE",
      merged: result.merged,
    });

    await notificationServiceInstance.createForUser(result.application.userId, {
      type: "SERVICE_APPLICATION",
      title: "درخواست خدمات‌دهنده تأیید شد",
      message: result.merged
        ? "دسته خدمت جدید به پروفایل شما اضافه شد."
        : "پروفایل خدمات‌دهنده شما فعال شد.",
      actionUrl: "/profile/service",
      metadata: {
        applicationId: id,
        serviceProfileId: result.serviceProfileId,
        kind: "SERVICE",
      },
    });

    return serializeApplication(result.application);
  }

  private async syncApprovedProfile(
    serviceProfileId: number,
    fields: {
      displayName: string;
      description: string;
      contactPhone: string;
      whatsappPhone: string | null;
      websiteUrl: string | null;
      instagramUrl: string | null;
      telegramUrl: string | null;
      cityId: number | null;
      provinceId: number | null;
      latitude: string;
      longitude: string;
      address: string;
      logoPath: string | null;
      coverPath: string | null;
      galleryPaths: string[];
      videoPublicId: string | null;
      kindPayload: ServiceKindPayload;
    },
  ) {
    await this.db.instance
      .update(serviceProfiles)
      .set({
        name: fields.displayName.trim(),
        description: fields.description.trim(),
        contactPhone: fields.contactPhone,
        whatsappPhone: fields.whatsappPhone,
        websiteUrl: fields.websiteUrl,
        instagramUrl: fields.instagramUrl,
        telegramUrl: fields.telegramUrl,
        cityId: fields.cityId,
        provinceId: fields.provinceId,
        latitude: fields.latitude,
        longitude: fields.longitude,
        address: (fields.address ?? "").trim(),
        logoPath: fields.logoPath,
        coverPath: fields.coverPath,
        galleryPaths: fields.galleryPaths,
        videoPublicId: fields.videoPublicId,
        categories: fields.kindPayload.categories,
        coverageProvinceIds: fields.kindPayload.coverageProvinceIds,
        coverageNationwide: fields.kindPayload.coverageNationwide,
        coverageNotes: fields.kindPayload.coverageNotes ?? null,
        defaultServiceRadiusKm: fields.kindPayload.defaultServiceRadiusKm ?? null,
        presenceSharingEnabled: fields.kindPayload.presenceSharingEnabled,
        yearsOfExperience: fields.kindPayload.yearsOfExperience ?? null,
        interestTags: fields.kindPayload.interestTags,
        specialtyPayload: fields.kindPayload.specialtyPayload ?? {},
      })
      .where(and(eq(serviceProfiles.id, serviceProfileId), isNull(serviceProfiles.deletedAt)));
  }

  private introColumns(
    data: Pick<
      CreateServiceApplicationSchemaType,
      | "displayName"
      | "description"
      | "contactPhone"
      | "whatsappPhone"
      | "websiteUrl"
      | "instagramUrl"
      | "telegramUrl"
      | "latitude"
      | "longitude"
      | "address"
      | "logoPath"
      | "coverPath"
      | "galleryPaths"
      | "videoPublicId"
    >,
    city: ResolvedCity | null,
  ) {
    const latitude = toDecimalString(data.latitude);
    const longitude = toDecimalString(data.longitude);
    if (latitude == null || longitude == null) {
      throw new AppError("موقعیت روی نقشه الزامی است.", 400);
    }
    return {
      displayName: data.displayName,
      description: data.description.trim(),
      contactPhone: data.contactPhone,
      whatsappPhone: data.whatsappPhone ?? null,
      websiteUrl: data.websiteUrl ?? null,
      instagramUrl: data.instagramUrl ?? null,
      telegramUrl: data.telegramUrl ?? null,
      cityId: city?.cityId ?? null,
      provinceId: city?.provinceId ?? null,
      latitude,
      longitude,
      address: (data.address ?? "").trim(),
      logoPath: data.logoPath,
      coverPath: data.coverPath ?? null,
      galleryPaths: data.galleryPaths ?? [],
      videoPublicId: data.videoPublicId ?? null,
    };
  }

  private assertHomeLocation(
    _kindPayload?: ServiceKindPayload | unknown,
    opts?: {
      latitude?: string | number | null;
      longitude?: string | number | null;
      address?: string | null;
      description?: string | null;
    },
  ) {
    void _kindPayload;
    if (opts) {
      if (opts.latitude == null || opts.longitude == null) {
        throw new AppError("موقعیت روی نقشه الزامی است.", 400);
      }
      if (!opts.description?.trim() || opts.description.trim().length < 10) {
        throw new AppError("معرفی خدمات باید حداقل ۱۰ کاراکتر باشد.", 400);
      }
    }
  }

  private async assertCanApply(
    userId: number,
    opts?: { exceptId?: number; categories?: string[] },
  ) {
    const exceptId = opts?.exceptId;
    const requested = opts?.categories ?? [];
    const profile = await serviceProfileServiceInstance.findByOwner(userId);
    if (profile) {
      const existingCategories = parseStringArray(profile.categories);
      if (requested.length === 0) {
        throw new AppError("پروفایل خدمات‌دهنده برای شما قبلاً فعال است.", 409);
      }
      const overlap = requested.filter((cat) => existingCategories.includes(cat));
      if (overlap.length > 0) {
        throw new AppError(
          `دسته ${overlap.join("، ")} قبلاً روی پروفایل خدمات‌دهنده فعال است.`,
          409,
        );
      }
    }

    const open = await this.db.instance
      .select({ id: serviceApplications.id, kindPayload: serviceApplications.kindPayload })
      .from(serviceApplications)
      .where(
        and(
          eq(serviceApplications.userId, userId),
          inArray(serviceApplications.status, [...OPEN_APPLICATION_STATUSES]),
          isNull(serviceApplications.deletedAt),
          exceptId ? sql`${serviceApplications.id} <> ${exceptId}` : undefined,
        ),
      );

    for (const row of open) {
      if (requested.length === 0) {
        throw new AppError("درخواست باز خدمات‌دهنده دارید.", 409);
      }
      const openCategories = parseServicePayload(row.kindPayload).categories as string[];
      const overlap = requested.filter((cat) => openCategories.includes(cat));
      if (overlap.length > 0) {
        throw new AppError("برای این دسته خدمت درخواست باز دارید.", 409);
      }
    }
  }

  private async requireOwned(userId: number, id: number) {
    const [row] = await this.db.instance
      .select()
      .from(serviceApplications)
      .where(
        and(
          eq(serviceApplications.id, id),
          eq(serviceApplications.userId, userId),
          isNull(serviceApplications.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async requireCity(cityId: number) {
    const city = await locationServiceInstance.resolveCity(this.db.instance, cityId);
    if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);
    return city;
  }

  private async allocateSlug(tx: DbOrTx, name: string) {
    for (let i = 0; i < 8; i += 1) {
      const candidate = slugify(name, "svc") + (i === 0 ? "" : `-${i + 1}`);
      const [existing] = await tx
        .select({ id: serviceProfiles.id })
        .from(serviceProfiles)
        .where(eq(serviceProfiles.slug, candidate))
        .limit(1);
      if (!existing) return candidate;
    }
    return slugify(name, "svc");
  }

  private async writeAudit(
    actorUserId: number,
    action: string,
    entityType: string,
    entityId: number,
    metadata: Record<string, unknown>,
  ) {
    await this.db.instance.insert(auditLogs).values({
      actorUserId,
      action,
      category: "ADMIN",
      entityType,
      entityId,
      metadata,
    });
  }
}

export const serviceApplicationServiceInstance = new ServiceApplicationService(dbServiceInstance);
