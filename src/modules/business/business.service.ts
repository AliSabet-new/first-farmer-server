import { and, asc, count, desc, eq, gte, inArray, isNull, like, or, sql } from "drizzle-orm";

import {
  auditLogs,
  businessApplications,
  businessOwnerClaims,
  businessProfiles,
  cities,
  equipmentBusinessProfiles,
  inputsBusinessProfiles,
  productBusinessProfiles,
  users,
} from "@/config";
import {
  ErrorDefinitions,
  MAX_OTP_TRY,
  OTP_EXPIRY_MS,
  generateRandomCode,
  patchPayload,
  parseStringArray,
  toDecimalString,
} from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import {
  escapeLikePattern,
  foldPersianForSearch,
  persianContainsWhere,
  persianLike,
  persianFoldedLikePattern,
  sqlFoldPersianColumn,
} from "@/common/utils/persian-search.utils";
import { slugify } from "@/common/utils/slug";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance, type ResolvedCity } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";

import {
  childMediaColumnsFromApplication,
  serializeChildMedia,
  toPublicUrl,
  toStoredPublicPath,
} from "@modules/business/business-child-media.utils";
import type {
  AdminApplicationListQuerySchemaType,
  AdminBusinessByPhoneQuerySchemaType,
  AdminBusinessListQuerySchemaType,
  AdminClaimOwnerPhoneSchemaType,
  AdminProvisionBusinessSchemaType,
  AdminProvisionPlatformBusinessSchemaType,
  AdminReviewApplicationSchemaType,
  AdminUpdatePlatformBusinessSchemaType,
  AdminVerifyOwnerClaimSchemaType,
  AdminRevokeBusinessKindSchemaType,
  AdminSoftDeleteBusinessSchemaType,
  AdminSetListingModeSchemaType,
  AdminSuspendBusinessSchemaType,
  BusinessMineQuerySchemaType,
  CreateBusinessApplicationSchemaType,
  PatchBusinessChildSchemaType,
  PatchMyBusinessSchemaType,
  PublicSupplierQuerySchemaType,
  UpdateBusinessApplicationSchemaType,
} from "@modules/business/business.dto";
import type { BusinessKind, GoodsBusinessKind } from "@/config/schema/enums";
import {
  coerceKindPayloadRaw,
  parseKindPayload,
  type GoodsKindPayload,
  type KindPayload,
} from "@modules/business/business-kind.registry";
import { parseSupplierRoles } from "@modules/business/supplier-specialty-form";
import { resolveSupplierRoleFilterCandidates, supplierRoleMembershipWhere } from "@modules/business/supplier-role-filter.utils";
import { TRUST_LEVEL } from "@modules/business/supplier-trust.constants";
import {
  assertNationalIdAvailableForUser,
  extractRegistrationIdentity,
  grantRegistrationTrust,
  unlockRequestsFromApprovedApplication,
} from "@modules/business/national-id-uniqueness.utils";
import { resolveOrCreateListingOwner } from "@modules/admin/listings/admin-listing-owner.utils";
import {
  assertGoodsBusinessKind,
  childBusinessProfileTable,
  supplierListingStack,
  supplierListingsTableName,
} from "@modules/supply/supply-kind.utils";
import { supplierDiscoveryScore } from "@modules/supply/supplier-discovery-rank";
import { normalizeIranPhone } from "@/common/utils/phone";
import { assertPhoneNotBlocked } from "@modules/blocked-phone/blocked-phone.service";
import { normalizeGalleryPaths } from "@modules/business/business-child-media.utils";
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";
import { sendSupportChatMessage } from "@modules/conversation/support-chat";

function mysqlAffectedRows(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  if (!header || typeof header !== "object") return 0;
  const row = header as { affectedRows?: number; rowsAffected?: number };
  return Number(row.affectedRows ?? row.rowsAffected ?? 0);
}

const OPEN_APPLICATION_STATUSES = ["DRAFT", "PENDING", "CHANGES_REQUESTED"] as const;

function defaultAdminKindPayload(kind: BusinessKind) {
  if (kind === "PRODUCT") {
    return {
      schemaVersion: 1 as const,
      roles: ["TRADER"],
      activityCategories: ["عمده"],
      transactionTypes: [] as string[],
      cooperationTypes: ["SPOT_SALE"],
      paymentTerms: ["FULL_AT_TRADE"],
      coverageProvinceIds: [] as number[],
      coverageNationwide: true,
      coverageExport: false,
      interestTags: [] as string[],
    };
  }
  if (kind === "INPUTS") {
    return {
      schemaVersion: 1 as const,
      roles: ["DISTRIBUTOR"],
      activityCategories: ["FERTILIZER"],
      transactionTypes: [] as string[],
      cooperationTypes: ["SPOT_SALE"],
      paymentTerms: ["FULL_AT_TRADE"],
      coverageProvinceIds: [] as number[],
      coverageNationwide: true,
      coverageExport: false,
      interestTags: [] as string[],
    };
  }
  return {
    schemaVersion: 1 as const,
    roles: ["DISTRIBUTOR"],
    activityCategories: ["PLASTIC_PIPES"],
    transactionTypes: [] as string[],
    cooperationTypes: ["SPOT_SALE"],
    paymentTerms: ["FULL_AT_TRADE"],
    coverageProvinceIds: [] as number[],
    coverageNationwide: true,
    coverageExport: false,
    interestTags: [] as string[],
  };
}

type ParentRow = typeof businessProfiles.$inferSelect;
type ChildRow = typeof productBusinessProfiles.$inferSelect;
type ApplicationRow = typeof businessApplications.$inferSelect;

/** MariaDB often returns JSON columns as strings — normalize before API responses / inserts. */
function serializeApplication<T extends ApplicationRow>(row: T) {
  const galleryPaths = parseStringArray(row.galleryPaths)
    .map((path) => toStoredPublicPath(path))
    .filter((path): path is string => Boolean(path));
  const logoPath = toStoredPublicPath(row.logoPath);
  const coverPath = toStoredPublicPath(row.coverPath);
  return {
    ...row,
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

function serializeChildBase(row: ChildRow) {
  const coverageProvinceIds = Array.isArray(row.coverageProvinceIds)
    ? row.coverageProvinceIds
    : parseStringArray(row.coverageProvinceIds)
        .map(Number)
        .filter((n) => Number.isFinite(n));
  return {
    ...row,
    roles: parseSupplierRoles(row.roles),
    activityCategories: parseStringArray(row.activityCategories),
    transactionTypes: parseStringArray(row.transactionTypes),
    cooperationTypes: parseStringArray(row.cooperationTypes),
    paymentTerms: parseStringArray(row.paymentTerms),
    coverageProvinceIds,
    interestTags: parseStringArray(row.interestTags),
  };
}

async function serializeChild(row: ChildRow | null, db: DbOrTx = dbServiceInstance.instance) {
  if (!row) return null;
  const media = await serializeChildMedia(row);
  const labels = await locationServiceInstance.getLabelsByCityIds(
    db,
    row.cityId != null ? [row.cityId] : [],
  );
  const location = row.cityId != null ? labels.get(row.cityId) : undefined;
  return {
    ...serializeChildBase(row),
    ...media,
    provinceId: row.provinceId ?? null,
    cityId: row.cityId ?? null,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    address: row.address ?? null,
    addressLine: row.address ?? null,
    cityName: location?.cityName ?? null,
    provinceName: location?.provinceName ?? null,
    locationLabel: location?.label ?? null,
  };
}

function mergeParentContactPatch(
  parent: ParentRow,
  application: Pick<ApplicationRow, "contactPhone" | "whatsappPhone" | "websiteUrl" | "instagramUrl" | "telegramUrl">,
) {
  return patchPayload({
    contactPhone: parent.contactPhone ? undefined : application.contactPhone,
    whatsappPhone: parent.whatsappPhone ? undefined : application.whatsappPhone,
    websiteUrl: parent.websiteUrl ? undefined : application.websiteUrl,
    instagramUrl: parent.instagramUrl ? undefined : application.instagramUrl,
    telegramUrl: parent.telegramUrl ? undefined : application.telegramUrl,
  });
}

async function serializeBusinessShell(row: ParentRow, db: DbOrTx) {
  const labels = await locationServiceInstance.getLabelsByCityIds(db, row.cityId != null ? [row.cityId] : []);
  const location = row.cityId != null ? labels.get(row.cityId) : undefined;

  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    slug: row.slug,
    status: row.status,
    statusReason: row.statusReason ?? null,
    contactPhone: row.contactPhone ?? null,
    supportPhone: row.supportPhone ?? null,
    whatsappPhone: row.whatsappPhone ?? null,
    websiteUrl: row.websiteUrl ?? null,
    instagramUrl: row.instagramUrl ?? null,
    telegramUrl: row.telegramUrl ?? null,
    provinceId: row.provinceId,
    cityId: row.cityId,
    latitude: row.latitude,
    longitude: row.longitude,
    address: row.address ?? null,
    addressLine: row.address ?? null,
    cityName: location?.cityName ?? null,
    provinceName: location?.provinceName ?? null,
    locationLabel: location?.label ?? null,
    trustLevel: row.trustLevel,
    trustScore: row.trustScore,
    listingMode: row.listingMode,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class BusinessService {
  constructor(private readonly db: DBService) {}

  async createApplication(userId: number, data: CreateBusinessApplicationSchemaType) {
    await this.assertCanApply(userId, data.kind);
    const city = data.cityId != null ? await this.requireCity(data.cityId) : null;
    const kindPayload = parseKindPayload(data.kind, data.kindPayload);
    this.assertHomeCityForApplication(data.kind, city?.cityId ?? null, kindPayload);

    const [inserted] = await this.db.instance
      .insert(businessApplications)
      .values({
        userId,
        kind: data.kind,
        status: "DRAFT",
        ...this.introColumns(data, city),
        kindPayload,
      })
      .$returningId();

    return this.getApplication(userId, inserted.id);
  }

  async updateApplication(userId: number, id: number, data: UpdateBusinessApplicationSchemaType) {
    const existing = await this.requireOwnedApplication(userId, id);
    if (existing.status === "APPROVED") {
      throw new AppError("درخواست تأییدشده قابل ویرایش نیست.", 409);
    }
    if (existing.status === "PENDING") {
      throw new AppError("درخواست در حال بررسی است. منتظر نتیجه بمانید یا صبر کنید تا وضعیت تغییر کند.", 409);
    }

    const kind = data.kind ?? existing.kind;
    if (data.kind && data.kind !== existing.kind) {
      await this.assertCanApply(userId, data.kind, existing.id);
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
      data.kindPayload !== undefined || data.kind
        ? parseKindPayload(kind, data.kindPayload ?? existing.kindPayload)
        : undefined;

    this.assertHomeCityForApplication(
      kind,
      cityId,
      kindPayload ?? existing.kindPayload,
    );

    const payload = patchPayload({
      kind,
      displayName: data.displayName,
      description: data.description,
      contactPhone: data.contactPhone,
      whatsappPhone: data.whatsappPhone,
      websiteUrl: data.websiteUrl,
      instagramUrl: data.instagramUrl,
      telegramUrl: data.telegramUrl,
      cityId,
      provinceId,
      latitude: data.latitude !== undefined ? toDecimalString(data.latitude) : undefined,
      longitude: data.longitude !== undefined ? toDecimalString(data.longitude) : undefined,
      address: data.address,
      logoPath: data.logoPath,
      coverPath: data.coverPath,
      galleryPaths: data.galleryPaths,
      videoPublicId: data.videoPublicId,
      kindPayload,
      status: existing.status === "REJECTED" ? ("DRAFT" as const) : undefined,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(businessApplications).set(payload).where(eq(businessApplications.id, id));
    }

    return this.getApplication(userId, id);
  }

  async submitApplication(userId: number, id: number) {
    const existing = await this.requireOwnedApplication(userId, id);
    if (existing.status === "APPROVED" || existing.status === "PENDING") {
      throw new AppError("این درخواست قبلاً ارسال شده است.", 409);
    }
    if (!existing.termsAcceptedAt && existing.status !== "CHANGES_REQUESTED") {
      // submit DTO already required terms; stamp now
    }

    await this.assertCanApply(userId, existing.kind, existing.id);
    const kindPayload = parseKindPayload(existing.kind, existing.kindPayload);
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
      .update(businessApplications)
      .set({
        status: "PENDING",
        termsAcceptedAt: existing.termsAcceptedAt ?? new Date(),
        rejectReason: null,
      })
      .where(eq(businessApplications.id, id));

    return this.getApplication(userId, id);
  }

  async listMine(userId: number, query: BusinessMineQuerySchemaType) {
    const { page, limit, kind, status } = query;
    const where = and(
      eq(businessApplications.userId, userId),
      isNull(businessApplications.deletedAt),
      kind ? eq(businessApplications.kind, kind) : undefined,
      status ? eq(businessApplications.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(businessApplications)
        .where(where)
        .orderBy(desc(businessApplications.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(businessApplications).where(where),
    ]);

    return { data: rows, pagination: buildPagePagination(page, limit, total) };
  }

  async getApplication(userId: number, id: number) {
    return serializeApplication(await this.requireOwnedApplication(userId, id));
  }

  async deleteRejectedApplication(userId: number, id: number) {
    const existing = await this.requireOwnedApplication(userId, id);
    if (existing.status !== "REJECTED") {
      throw new AppError("فقط درخواست ردشده قابل حذف است.", 409);
    }

    const result = await this.db.instance
      .update(businessApplications)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(businessApplications.id, id),
          eq(businessApplications.userId, userId),
          eq(businessApplications.status, "REJECTED"),
          isNull(businessApplications.deletedAt),
        ),
      );

    if (mysqlAffectedRows(result) === 0) {
      throw new AppError("این درخواست دیگر قابل حذف نیست.", 409);
    }

    return { id };
  }

  async getMine(userId: number, businessId?: number) {
    const [parentRow, serviceRow, businesses] = await Promise.all([
      businessId != null ? this.requireOwnedParent(userId, businessId) : this.findParentByOwner(userId),
      serviceProfileServiceInstance.findByOwner(userId),
      this.listOwnedBusinessCards(userId),
    ]);

    let parent = parentRow;
    if (parent && (parent.trustLevel ?? 1) < TRUST_LEVEL.VERIFIED) {
      const trustLevel = await unlockRequestsFromApprovedApplication(this.db.instance, {
        domain: "GOODS",
        userId,
        profileId: parent.id,
        trustLevel: parent.trustLevel,
      });
      if (trustLevel !== parent.trustLevel) parent = { ...parent, trustLevel };
    }

    let serviceProfile = serviceRow;
    if (serviceProfile && (serviceProfile.trustLevel ?? 1) < 2) {
      const trustLevel = await unlockRequestsFromApprovedApplication(this.db.instance, {
        domain: "SERVICE",
        userId,
        profileId: serviceProfile.id,
        trustLevel: serviceProfile.trustLevel,
      });
      if (trustLevel !== serviceProfile.trustLevel) serviceProfile = { ...serviceProfile, trustLevel };
    }

    const service = serviceProfile
      ? await serviceProfileServiceInstance.serializeMine(serviceProfile)
      : null;

    if (!parent) {
      return { business: null, product: null, inputs: null, equipment: null, service, businesses };
    }

    const [product, inputs, equipment] = await Promise.all([
      this.findGoodsChild("PRODUCT", parent.id),
      this.findGoodsChild("INPUTS", parent.id),
      this.findGoodsChild("EQUIPMENT", parent.id),
    ]);

    return {
      business: await serializeBusinessShell(parent, this.db.instance),
      product: await serializeChild(product, this.db.instance),
      inputs: await serializeChild(inputs, this.db.instance),
      equipment: await serializeChild(equipment, this.db.instance),
      service,
      businesses,
    };
  }

  async patchMine(userId: number, data: PatchMyBusinessSchemaType) {
    const parent = await this.requireOwnedParent(userId, data.businessId);
    if (parent.status === "SUSPENDED") {
      throw new AppError(
        "این کسب‌وکار توسط مدیریت غیرفعال شده است. برای ویرایش با پشتیبانی تماس بگیرید.",
        403,
      );
    }
    // Owner may soft-pause (INACTIVE) but cannot unsuspend — only admin can set ACTIVE after SUSPENDED.
    if (data.status === "ACTIVE" && parent.status !== "ACTIVE") {
      throw new AppError("فعال‌سازی مجدد فقط توسط مدیریت امکان‌پذیر است.", 403);
    }

    let cityId = parent.cityId;
    let provinceId = parent.provinceId;
    if (data.cityId != null) {
      const city = await this.requireCity(data.cityId);
      cityId = city.cityId;
      provinceId = city.provinceId;
    }

    const payload = patchPayload({
      contactPhone: data.contactPhone,
      whatsappPhone: data.whatsappPhone,
      websiteUrl: data.websiteUrl,
      instagramUrl: data.instagramUrl,
      telegramUrl: data.telegramUrl,
      cityId,
      provinceId,
      latitude: data.latitude !== undefined ? toDecimalString(data.latitude) : undefined,
      longitude: data.longitude !== undefined ? toDecimalString(data.longitude) : undefined,
      address: data.address,
      status: data.status,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(businessProfiles).set(payload).where(eq(businessProfiles.id, parent.id));
    }

    return this.getMine(userId, data.businessId);
  }

  async patchChild(userId: number, kind: BusinessKind, data: PatchBusinessChildSchemaType) {
    const parent = await this.requireOwnedParent(userId, data.businessId);
    if (parent.status === "SUSPENDED") {
      throw new AppError(
        "این کسب‌وکار توسط مدیریت غیرفعال شده است. برای ویرایش با پشتیبانی تماس بگیرید.",
        403,
      );
    }

    const goodsKind = assertGoodsBusinessKind(kind);
    const child = await this.findGoodsChild(goodsKind, parent.id);
    if (!child) throw new AppError("این نوع فعالیت هنوز تأیید نشده است.", 404);

    const table = childBusinessProfileTable(goodsKind);
    const payload: Record<string, unknown> = {};
    if (data.status) payload.status = data.status;
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.description !== undefined) payload.description = data.description?.trim() || null;
    if (data.kindPayload !== undefined) {
      const parsed = parseKindPayload(goodsKind, data.kindPayload);
      Object.assign(payload, this.goodsChildColumnsFromPayload(parsed as GoodsKindPayload));
    }
    if (data.coverageProvinceIds !== undefined) {
      payload.coverageProvinceIds = data.coverageProvinceIds;
    }
    if (data.coverageNationwide !== undefined) {
      payload.coverageNationwide = data.coverageNationwide;
    }
    if (data.coverageExport !== undefined) {
      payload.coverageExport = data.coverageExport;
    }
    if (data.coverageNotes !== undefined) {
      payload.coverageNotes = data.coverageNotes?.trim() || null;
    }
    if (data.cityId != null) {
      const city = await this.requireCity(data.cityId);
      payload.cityId = city.cityId;
      payload.provinceId = city.provinceId;
    }
    if (data.latitude !== undefined) {
      payload.latitude = toDecimalString(data.latitude);
    }
    if (data.longitude !== undefined) {
      payload.longitude = toDecimalString(data.longitude);
    }
    if (data.address !== undefined) {
      payload.address = data.address?.trim() || null;
    }
    if (data.logoPath !== undefined) {
      const nextLogo = toStoredPublicPath(data.logoPath);
      if (!nextLogo) throw new AppError("لوگو الزامی است.", 400);
      payload.logoPath = nextLogo;
    }
    if (data.coverPath !== undefined) {
      payload.coverPath = toStoredPublicPath(data.coverPath);
    }
    if (data.galleryPaths !== undefined) {
      payload.galleryPaths = data.galleryPaths
        .map((path) => toStoredPublicPath(path))
        .filter((path): path is string => Boolean(path));
    }
    if (data.videoPublicId !== undefined) {
      payload.videoPublicId = data.videoPublicId || null;
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(table).set(payload).where(eq(table.businessId, parent.id));
    }

    return this.getMine(userId, data.businessId);
  }

  async listPublic(kind: BusinessKind, query: PublicSupplierQuerySchemaType) {
    const goodsKind = assertGoodsBusinessKind(kind);
    const { page, limit, cityId, provinceId, search, role, verifiedOnly, hasProductsOnly, sort } = query;
    const child = childBusinessProfileTable(goodsKind);
    const listingsTable = supplierListingsTableName(goodsKind);
    const needle = search?.trim();
    const roleCandidates = resolveSupplierRoleFilterCandidates(goodsKind, role);

    const hasProductsExists = sql`EXISTS (
      SELECT 1 FROM ${sql.raw(listingsTable)} AS listing
      WHERE listing.business_id = ${businessProfiles.id}
        AND listing.status = 'ACTIVE'
        AND listing.approval_status = 'APPROVED'
        AND listing.deleted_at IS NULL
        AND (listing.published_at IS NULL OR listing.published_at <= CURRENT_TIMESTAMP(3))
    )`;

    const listingCountExpr = sql<number>`(
      SELECT COUNT(*) FROM ${sql.raw(listingsTable)} AS listing
      WHERE listing.business_id = ${businessProfiles.id}
        AND listing.status = 'ACTIVE'
        AND listing.approval_status = 'APPROVED'
        AND listing.deleted_at IS NULL
        AND (listing.published_at IS NULL OR listing.published_at <= CURRENT_TIMESTAMP(3))
    )`;

    const roleWhere = roleCandidates ? supplierRoleMembershipWhere(child.roles, roleCandidates) : undefined;

    const listingTitleExists = needle
      ? sql`EXISTS (
          SELECT 1 FROM ${sql.raw(listingsTable)} AS listing
          WHERE listing.business_id = ${businessProfiles.id}
            AND listing.status = 'ACTIVE'
            AND listing.approval_status = 'APPROVED'
            AND listing.deleted_at IS NULL
            AND (listing.published_at IS NULL OR listing.published_at <= CURRENT_TIMESTAMP(3))
            AND ${sqlFoldPersianColumn(sql`listing.title`)} LIKE ${persianFoldedLikePattern(needle)}
        )`
      : undefined;

    const searchWhere = needle
      ? or(persianLike(child.name, needle), listingTitleExists!)
      : undefined;

    // Public catalog only after admin approval raised trust (registration alone stays PENDING).
    const where = and(
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      eq(child.status, "ACTIVE"),
      gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
      cityId ? eq(child.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      verifiedOnly ? gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED) : undefined,
      roleWhere,
      hasProductsOnly ? hasProductsExists : undefined,
      searchWhere,
    );

    // Hard lanes:
    // 1. verified (trust >= 2) that already have a live listing
    // 2. verified without a listing
    // 3. unverified
    // Inside a lane, featured (3) still beats green (2), then the chosen sort.
    const catalogLane = desc(sql<number>`CASE
      WHEN ${businessProfiles.trustLevel} >= 2 AND ${hasProductsExists} THEN 2
      WHEN ${businessProfiles.trustLevel} >= 2 THEN 1
      ELSE 0
    END`);
    const trustLane = desc(businessProfiles.trustLevel);
    const foldedPrefix = needle
      ? `${escapeLikePattern(foldPersianForSearch(needle))}%`
      : undefined;
    const searchRelevance = needle
      ? desc(sql<number>`CASE
          WHEN ${sqlFoldPersianColumn(child.name)} LIKE ${foldedPrefix} THEN 3
          WHEN ${sqlFoldPersianColumn(child.name)} LIKE ${persianFoldedLikePattern(needle)} THEN 2
          WHEN ${listingTitleExists} THEN 1
          ELSE 0
        END`)
      : undefined;
    const sortOrder =
      sort === "rating"
        ? [desc(businessProfiles.trustScore), desc(businessProfiles.id)]
        : sort === "products"
          ? [desc(listingCountExpr), desc(businessProfiles.id)]
          : sort === "experience"
            ? [desc(child.yearsOfExperience), desc(businessProfiles.id)]
            : sort === "newest"
              ? [desc(businessProfiles.publishedAt), desc(businessProfiles.id)]
              : [desc(supplierDiscoveryScore(goodsKind)), desc(businessProfiles.id)];
    const orderBy = [
      catalogLane,
      trustLane,
      ...(searchRelevance ? [searchRelevance] : []),
      ...sortOrder,
    ];

    const base = this.db.instance
      .select({
        id: businessProfiles.id,
        name: child.name,
        slug: businessProfiles.slug,
        description: child.description,
        logoPath: child.logoPath,
        coverPath: child.coverPath,
        cityId: child.cityId,
        publishedAt: businessProfiles.publishedAt,
        trustLevel: businessProfiles.trustLevel,
        trustScore: businessProfiles.trustScore,
        listingMode: businessProfiles.listingMode,
        roles: child.roles,
        activityCategories: child.activityCategories,
        yearsOfExperience: child.yearsOfExperience,
        interestTags: child.interestTags,
      })
      .from(businessProfiles)
      .innerJoin(child, eq(child.businessId, businessProfiles.id))
      .leftJoin(cities, eq(child.cityId, cities.id));

    const [rows, [{ total }]] = await Promise.all([
      base
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(businessProfiles)
        .innerJoin(child, eq(child.businessId, businessProfiles.id))
        .leftJoin(cities, eq(child.cityId, cities.id))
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
        const coverPath = toStoredPublicPath(row.coverPath);
        return {
          id: row.id,
          name: row.name,
          slug: row.slug,
          description: row.description,
          logoPath,
          coverPath,
          logoUrl: toPublicUrl(logoPath),
          cityId: row.cityId,
          publishedAt: row.publishedAt,
          trustLevel: row.trustLevel,
          trustScore: row.trustScore,
          listingMode: row.listingMode,
          activityCategories: parseStringArray(row.activityCategories),
          yearsOfExperience: row.yearsOfExperience,
          interestTags: parseStringArray(row.interestTags),
          supplierRoles: parseSupplierRoles(row.roles),
          kind: goodsKind,
          cityName: location?.cityName ?? null,
          provinceName: location?.provinceName ?? null,
          locationLabel: location?.label ?? null,
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getPublicBySlug(kind: BusinessKind, slug: string) {
    const goodsKind = assertGoodsBusinessKind(kind);
    const [parent] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.slug, slug),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
        ),
      )
      .limit(1);
    if (!parent) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const child = await this.findGoodsChild(goodsKind, parent.id);
    if (!child || child.status !== "ACTIVE") throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const shell = await serializeBusinessShell(parent, this.db.instance);
    const owner = parent.ownerUserId == null
      ? null
      : (
          await this.db.instance
            .select({
              id: users.id,
              phone: users.phone,
              firstName: users.firstName,
              lastName: users.lastName,
            })
            .from(users)
            .where(and(eq(users.id, parent.ownerUserId), isNull(users.deletedAt)))
            .limit(1)
        )[0] ?? null;
    const childMedia = await serializeChildMedia(child);
    const childLabels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      child.cityId != null ? [child.cityId] : [],
    );
    const childLocation = child.cityId != null ? childLabels.get(child.cityId) : undefined;

    return {
      ...shell,
      ...childMedia,
      // Stack HQ location (not the shared parent shell location).
      provinceId: child.provinceId ?? null,
      cityId: child.cityId ?? null,
      latitude: child.latitude ?? null,
      longitude: child.longitude ?? null,
      address: child.address ?? null,
      addressLine: child.address ?? null,
      cityName: childLocation?.cityName ?? null,
      provinceName: childLocation?.provinceName ?? null,
      locationLabel: childLocation?.label ?? null,
      kind: goodsKind,
      owner: owner
        ? {
            id: owner.id,
            phone: owner.phone ?? null,
            firstName: owner.firstName ?? null,
            lastName: owner.lastName ?? null,
          }
        : null,
      name: child.name,
      displayName: child.name,
      description: child.description ?? null,
      supplierRoles: parseSupplierRoles(child.roles ?? []),
      activityCategories: parseStringArray(child.activityCategories),
      transactionTypes: "transactionTypes" in child ? parseStringArray(child.transactionTypes) : [],
      cooperationTypes: "cooperationTypes" in child ? parseStringArray(child.cooperationTypes) : [],
      paymentTerms: "paymentTerms" in child ? parseStringArray(child.paymentTerms) : [],
      interestTags: parseStringArray(child.interestTags),
      yearsOfExperience: child.yearsOfExperience ?? null,
      coverageNationwide: child.coverageNationwide,
      coverageExport: child.coverageExport,
      coverageNotes: child.coverageNotes,
      product: goodsKind === "PRODUCT" ? await serializeChild(child, this.db.instance) : null,
      inputs: goodsKind === "INPUTS" ? await serializeChild(child, this.db.instance) : null,
      equipment: goodsKind === "EQUIPMENT" ? await serializeChild(child, this.db.instance) : null,
    };
  }

  async adminGetApplication(id: number) {
    const [row] = await this.db.instance
      .select({
        application: businessApplications,
        userPhone: users.phone,
      })
      .from(businessApplications)
      .leftJoin(users, eq(users.id, businessApplications.userId))
      .where(and(eq(businessApplications.id, id), isNull(businessApplications.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return {
      ...serializeApplication(row.application),
      userPhone: row.userPhone ?? null,
    };
  }

  /** Admin helper: Shahkar on the membership application (account phone × کد ملی). */
  async adminCheckApplicationShahkar(id: number) {
    const detail = await this.adminGetApplication(id);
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

  /**
   * Admin override: edit application fields in any status (except deleted).
   * When APPROVED + linked business, sync parent + child profile core fields.
   */
  async adminUpdateApplication(id: number, data: UpdateBusinessApplicationSchemaType) {
    const [existing] = await this.db.instance
      .select()
      .from(businessApplications)
      .where(and(eq(businessApplications.id, id), isNull(businessApplications.deletedAt)))
      .limit(1);
    if (!existing) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const kind = data.kind ?? existing.kind;
    if (data.kind && data.kind !== existing.kind) {
      throw new AppError("تغییر نوع عضویت از پنل ادمین مجاز نیست.", 400);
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
        ? parseKindPayload(kind, data.kindPayload)
        : undefined;

    this.assertHomeCityForApplication(
      kind,
      cityId,
      kindPayload ?? existing.kindPayload,
    );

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
      latitude: data.latitude !== undefined ? toDecimalString(data.latitude) : undefined,
      longitude: data.longitude !== undefined ? toDecimalString(data.longitude) : undefined,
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
      await this.db.instance.update(businessApplications).set(payload).where(eq(businessApplications.id, id));
    }

    if (existing.status === "APPROVED" && existing.businessId != null) {
      await this.syncApprovedBusinessFromApplication(existing.businessId, kind, {
        displayName: data.displayName ?? existing.displayName,
        description:
          data.description !== undefined ? data.description : existing.description,
        contactPhone: data.contactPhone ?? existing.contactPhone,
        whatsappPhone:
          data.whatsappPhone !== undefined ? data.whatsappPhone : existing.whatsappPhone,
        websiteUrl: data.websiteUrl !== undefined ? data.websiteUrl : existing.websiteUrl,
        instagramUrl:
          data.instagramUrl !== undefined ? data.instagramUrl : existing.instagramUrl,
        telegramUrl:
          data.telegramUrl !== undefined ? data.telegramUrl : existing.telegramUrl,
        cityId,
        provinceId,
        latitude:
          data.latitude !== undefined
            ? toDecimalString(data.latitude) ?? null
            : existing.latitude != null
              ? String(existing.latitude)
              : null,
        longitude:
          data.longitude !== undefined
            ? toDecimalString(data.longitude) ?? null
            : existing.longitude != null
              ? String(existing.longitude)
              : null,
        address: data.address !== undefined ? data.address : existing.address,
        logoPath:
          data.logoPath !== undefined
            ? toStoredPublicPath(data.logoPath)
            : existing.logoPath,
        coverPath:
          data.coverPath !== undefined
            ? toStoredPublicPath(data.coverPath)
            : existing.coverPath,
        galleryPaths:
          data.galleryPaths !== undefined
            ? data.galleryPaths
                .map((path) => toStoredPublicPath(path))
                .filter((path): path is string => Boolean(path))
            : normalizeGalleryPaths(existing.galleryPaths),
        videoPublicId:
          data.videoPublicId !== undefined ? data.videoPublicId : existing.videoPublicId,
        kindPayload:
          kindPayload ??
          parseKindPayload(kind, coerceKindPayloadRaw(existing.kindPayload)),
      });
    }

    return this.adminGetApplication(id);
  }

  private async syncApprovedBusinessFromApplication(
    businessId: number,
    kind: BusinessKind,
    fields: {
      displayName: string;
      description: string | null;
      contactPhone: string | null;
      whatsappPhone: string | null;
      websiteUrl: string | null;
      instagramUrl: string | null;
      telegramUrl: string | null;
      cityId: number | null;
      provinceId: number | null;
      latitude: string | null;
      longitude: string | null;
      address: string | null;
      logoPath: string | null;
      coverPath: string | null;
      galleryPaths: string[];
      videoPublicId: string | null;
      kindPayload: KindPayload;
    },
  ) {
    const parentPayload = patchPayload({
      contactPhone: fields.contactPhone,
      whatsappPhone: fields.whatsappPhone,
      websiteUrl: fields.websiteUrl,
      instagramUrl: fields.instagramUrl,
      telegramUrl: fields.telegramUrl,
      cityId: fields.cityId,
      provinceId: fields.provinceId,
      latitude: fields.latitude,
      longitude: fields.longitude,
      address: fields.address,
    });
    if (Object.keys(parentPayload).length > 0) {
      await this.db.instance
        .update(businessProfiles)
        .set(parentPayload)
        .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)));
    }

    const childBase = {
      name: fields.displayName.trim(),
      description: fields.description?.trim() || null,
      cityId: fields.cityId,
      provinceId: fields.provinceId,
      latitude: fields.latitude,
      longitude: fields.longitude,
      address: fields.address?.trim() || null,
      logoPath: fields.logoPath,
      coverPath: fields.coverPath,
      galleryPaths: fields.galleryPaths,
      videoPublicId: fields.videoPublicId,
    };

    const goodsKind = assertGoodsBusinessKind(kind);
    const table = childBusinessProfileTable(goodsKind);
    await this.db.instance
      .update(table)
      .set({
        ...childBase,
        ...this.goodsChildColumnsFromPayload(fields.kindPayload as GoodsKindPayload),
      })
      .where(eq(table.businessId, businessId));
  }

  async adminListApplications(query: AdminApplicationListQuerySchemaType) {
    const { page, limit, kind, status, search } = query;
    const needle = search?.trim();
    const where = and(
      isNull(businessApplications.deletedAt),
      kind ? eq(businessApplications.kind, kind) : undefined,
      status ? eq(businessApplications.status, status) : undefined,
      needle
        ? or(
            persianLike(businessApplications.displayName, needle),
            like(businessApplications.contactPhone, `%${needle}%`),
            like(users.phone, `%${needle}%`),
          )
        : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({ application: businessApplications, ownerPhone: users.phone })
        .from(businessApplications)
        .leftJoin(users, eq(users.id, businessApplications.userId))
        .where(where)
        .orderBy(desc(businessApplications.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(businessApplications)
        .leftJoin(users, eq(users.id, businessApplications.userId))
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
        const serialized = serializeApplication(row.application);
        const location =
          row.application.cityId != null ? labels.get(row.application.cityId) : undefined;
        return {
          ...serialized,
          ownerPhone: row.ownerPhone,
          cityName: location?.cityName ?? null,
          provinceName: location?.provinceName ?? null,
          locationLabel: location?.label ?? null,
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async adminLookupByPhone(query: AdminBusinessByPhoneQuerySchemaType) {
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
      return { user: null, business: null, child: null };
    }

    const parent = await this.findParentByOwner(user.id);
    const child = parent
      ? await this.findGoodsChild(assertGoodsBusinessKind(query.kind), parent.id)
      : null;
    return { user, business: parent, child };
  }

  async adminProvisionByPhone(adminUserId: number, data: AdminProvisionBusinessSchemaType) {
    const phone = normalizeIranPhone(data.ownerPhone);
    const userId = await resolveOrCreateListingOwner(this.db.instance, {
      ownerPhone: phone,
      ownerFirstName: data.ownerFirstName,
      ownerLastName: data.ownerLastName,
    });

    await this.assertCanApply(userId, data.kind);
    const city = data.cityId != null ? await this.requireCity(data.cityId) : null;
    const kindPayload = {
      ...parseKindPayload(data.kind, data.kindPayload ?? defaultAdminKindPayload(data.kind)),
      adminUnlocked: true as const,
    };
    this.assertHomeCityForApplication(data.kind, city?.cityId ?? null, kindPayload);
    const contactPhone = data.contactPhone ? normalizeIranPhone(data.contactPhone) : phone;
    const intro = {
      kind: data.kind,
      kindPayload,
      displayName: data.displayName.trim(),
      description: data.description?.trim() || null,
      contactPhone,
      whatsappPhone: data.whatsappPhone ?? null,
      websiteUrl: data.websiteUrl ?? null,
      instagramUrl: data.instagramUrl ?? null,
      telegramUrl: data.telegramUrl ?? null,
      cityId: data.cityId,
      latitude: data.latitude,
      longitude: data.longitude,
      address: data.address ?? null,
      logoPath: data.logoPath,
      coverPath: data.coverPath ?? null,
      galleryPaths: data.galleryPaths ?? [],
      videoPublicId: data.videoPublicId,
    };

    const [inserted] = await this.db.instance
      .insert(businessApplications)
      .values({
        userId,
        kind: data.kind,
        status: "PENDING",
        termsAcceptedAt: new Date(),
        ...this.introColumns(intro, city),
        kindPayload,
      })
      .$returningId();

    return this.approveApplication(adminUserId, inserted.id);
  }

  async adminProvisionPlatform(adminUserId: number, data: AdminProvisionPlatformBusinessSchemaType) {
    const city = data.cityId != null ? await this.requireCity(data.cityId) : null;
    const kindPayload = parseKindPayload(data.kind, data.kindPayload ?? defaultAdminKindPayload(data.kind));
    this.assertHomeCityForApplication(data.kind, city?.cityId ?? null, kindPayload);
    if (!toStoredPublicPath(data.logoPath)) {
      throw new AppError("لوگو الزامی است.", 400);
    }
    const supportPhone = data.supportPhone?.trim() || null;
    if (supportPhone) await assertPhoneNotBlocked(this.db.instance, supportPhone);

    const businessId = await this.db.instance.transaction(async (tx) => {
      const slug = await this.allocateSlug(tx, data.displayName.trim());
      const [inserted] = await tx
        .insert(businessProfiles)
        .values({
          ownerUserId: null,
          slug,
          contactPhone: null,
          supportPhone,
          whatsappPhone: data.whatsappPhone ?? null,
          websiteUrl: data.websiteUrl ?? null,
          instagramUrl: data.instagramUrl ?? null,
          telegramUrl: data.telegramUrl ?? null,
          provinceId: city?.provinceId ?? null,
          cityId: city?.cityId ?? null,
          latitude: toDecimalString(data.latitude) ?? null,
          longitude: toDecimalString(data.longitude) ?? null,
          address: data.address ?? null,
          status: "ACTIVE",
          // Must be verified by admin before landing / verified-only surfaces.
          trustLevel: TRUST_LEVEL.BASE,
          listingMode: data.listingMode,
          publishedAt: new Date(),
        })
        .$returningId();

      await this.insertChild(tx, data.kind, inserted.id, kindPayload, {
        name: data.displayName.trim(),
        description: data.description?.trim() || null,
        provinceId: city?.provinceId ?? null,
        cityId: city?.cityId ?? null,
        latitude: toDecimalString(data.latitude) ?? null,
        longitude: toDecimalString(data.longitude) ?? null,
        address: data.address ?? null,
        ...childMediaColumnsFromApplication(data),
      });

      return inserted.id;
    });

    await this.writeAudit(adminUserId, "BUSINESS_PLATFORM_PROVISION", "BUSINESS", businessId, {
      kind: data.kind,
      listingMode: data.listingMode,
    });

    return this.adminGetBusiness(businessId);
  }

  async adminReviewApplication(adminUserId: number, id: number, data: AdminReviewApplicationSchemaType) {
    if (data.action === "APPROVE") {
      return this.approveApplication(adminUserId, id);
    }

    const updated = await this.db.instance
      .update(businessApplications)
      .set({
        status: data.action === "REJECT" ? "REJECTED" : "CHANGES_REQUESTED",
        rejectReason: data.reason ?? null,
        reviewedBy: adminUserId,
        reviewedAt: new Date(),
      })
      .where(and(eq(businessApplications.id, id), eq(businessApplications.status, "PENDING")));

    if (mysqlAffectedRows(updated) === 0) {
      throw new AppError("این درخواست در انتظار بررسی نیست.", 409);
    }

    const [row] = await this.db.instance.select().from(businessApplications).where(eq(businessApplications.id, id)).limit(1);
    if (row) {
      await notificationServiceInstance.createForUser(row.userId, {
        type: "BUSINESS_APPLICATION",
        title: data.action === "REJECT" ? "درخواست کسب‌وکار رد شد" : "نیاز به اصلاح درخواست کسب‌وکار",
        message: data.reason ?? "",
        actionUrl: "/profile/business",
        metadata: { applicationId: id, action: data.action },
      });
    }

    return row ? serializeApplication(row) : row;
  }

  async suspendBusiness(adminUserId: number, businessId: number, data: AdminSuspendBusinessSchemaType) {
    const [row] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const reason =
      data.status === "SUSPENDED" ? (data.reason?.trim() || null) : null;

    await this.db.instance
      .update(businessProfiles)
      .set({
        status: data.status,
        statusReason: reason,
      })
      .where(eq(businessProfiles.id, businessId));

    await this.writeAudit(adminUserId, "BUSINESS_SUSPEND", "BUSINESS", businessId, {
      status: data.status,
      reason,
    });

    if (row.ownerUserId != null) await notificationServiceInstance.createForUser(row.ownerUserId, {
      type: "BUSINESS_APPLICATION",
      title:
        data.status === "SUSPENDED"
          ? "پروفایل کسب‌وکار غیرفعال شد"
          : "پروفایل کسب‌وکار دوباره فعال شد",
      message:
        data.status === "SUSPENDED"
          ? reason ?? "پروفایل شما توسط مدیریت غیرفعال شد."
          : "پروفایل شما دوباره در لیست عمومی نمایش داده می‌شود.",
      actionUrl: "/profile/business",
      metadata: { businessId, status: data.status, reason },
    });

    return this.adminGetBusiness(businessId);
  }

  async adminListBusinesses(query: AdminBusinessListQuerySchemaType) {
    const { page, limit, search, status } = query;
    const needle = search?.trim();
    const where = and(
      isNull(businessProfiles.deletedAt),
      status ? eq(businessProfiles.status, status) : undefined,
      needle
        ? or(
            persianContainsWhere(
              [
                productBusinessProfiles.name,
                inputsBusinessProfiles.name,
                equipmentBusinessProfiles.name,
                businessProfiles.slug,
              ],
              needle,
            ),
            like(users.phone, `%${needle}%`),
            like(businessProfiles.contactPhone, `%${needle}%`),
            like(businessProfiles.supportPhone, `%${needle}%`),
          )
        : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          business: businessProfiles,
          ownerPhone: users.phone,
          ownerFirstName: users.firstName,
          ownerLastName: users.lastName,
          productName: productBusinessProfiles.name,
          productStatus: productBusinessProfiles.status,
          inputsName: inputsBusinessProfiles.name,
          inputsStatus: inputsBusinessProfiles.status,
          equipmentName: equipmentBusinessProfiles.name,
          equipmentStatus: equipmentBusinessProfiles.status,
        })
        .from(businessProfiles)
        .leftJoin(users, eq(users.id, businessProfiles.ownerUserId))
        .leftJoin(
          productBusinessProfiles,
          eq(productBusinessProfiles.businessId, businessProfiles.id),
        )
        .leftJoin(
          inputsBusinessProfiles,
          eq(inputsBusinessProfiles.businessId, businessProfiles.id),
        )
        .leftJoin(
          equipmentBusinessProfiles,
          eq(equipmentBusinessProfiles.businessId, businessProfiles.id),
        )
        .where(where)
        .orderBy(desc(businessProfiles.updatedAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(businessProfiles)
        .leftJoin(users, eq(users.id, businessProfiles.ownerUserId))
        .leftJoin(
          productBusinessProfiles,
          eq(productBusinessProfiles.businessId, businessProfiles.id),
        )
        .leftJoin(
          inputsBusinessProfiles,
          eq(inputsBusinessProfiles.businessId, businessProfiles.id),
        )
        .leftJoin(
          equipmentBusinessProfiles,
          eq(equipmentBusinessProfiles.businessId, businessProfiles.id),
        )
        .where(where),
    ]);

    return {
      data: rows.map((row) => {
        const kinds = [
          row.productStatus ? "PRODUCT" : null,
          row.inputsStatus ? "INPUTS" : null,
          row.equipmentStatus ? "EQUIPMENT" : null,
        ].filter(Boolean);
        const name =
          row.productName ||
          row.inputsName ||
          row.equipmentName ||
          row.business.slug;
        return {
          id: row.business.id,
          slug: row.business.slug,
          status: row.business.status,
          name,
          contactPhone: row.business.contactPhone,
          trustLevel: row.business.trustLevel,
          ownerUserId: row.business.ownerUserId,
          ownerPhone: row.ownerPhone,
          ownerName: [row.ownerFirstName, row.ownerLastName].filter(Boolean).join(" ") || null,
          kinds,
          publishedAt: row.business.publishedAt,
          createdAt: row.business.createdAt,
          updatedAt: row.business.updatedAt,
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async setListingMode(businessId: number, data: AdminSetListingModeSchemaType) {
    const [row] = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    await this.db.instance
      .update(businessProfiles)
      .set({ listingMode: data.listingMode })
      .where(eq(businessProfiles.id, businessId));

    return this.adminGetBusiness(businessId);
  }

  async sendOwnerClaim(adminUserId: number, businessId: number, data: AdminClaimOwnerPhoneSchemaType) {
    await this.requireUnownedBusiness(businessId);
    const phone = normalizeIranPhone(data.phone);
    await assertPhoneNotBlocked(this.db.instance, phone);
    const userId = await resolveOrCreateListingOwner(this.db.instance, { ownerPhone: phone });

    const otpCode = generateRandomCode(6, "number");
    const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);
    await this.db.instance
      .insert(businessOwnerClaims)
      .values({
        businessId,
        phone,
        otpCode,
        otpExpiry,
        otpTryCount: 0,
        createdBy: adminUserId,
      })
      .onDuplicateKeyUpdate({
        set: { phone, otpCode, otpExpiry, otpTryCount: 0, createdBy: adminUserId },
      });

    await sendSupportChatMessage(
      this.db.instance,
      userId,
      `کد اتصال فروشگاه: ${otpCode}\nاین کد را به پشتیبانی بدهید. تا ۲ دقیقه معتبر است.`,
    );
    return { businessId, phone, sent: true as const, channel: "chat" as const };
  }

  async verifyOwnerClaim(adminUserId: number, businessId: number, data: AdminVerifyOwnerClaimSchemaType) {
    await this.requireUnownedBusiness(businessId);
    const phone = normalizeIranPhone(data.phone);
    const [claim] = await this.db.instance
      .select()
      .from(businessOwnerClaims)
      .where(eq(businessOwnerClaims.businessId, businessId))
      .limit(1);
    if (!claim || claim.phone !== phone) {
      throw new AppError("برای این شماره کدی ارسال نشده است.", 400);
    }
    if (claim.otpTryCount >= MAX_OTP_TRY) {
      throw new AppError(...ErrorDefinitions.Auth.TooManyOtpAttempts);
    }
    if (claim.otpExpiry.getTime() <= Date.now() || !claim.otpCode) {
      throw new AppError(...ErrorDefinitions.Validation.WrongCode);
    }
    if (claim.otpCode !== data.otpCode.trim()) {
      const nextTryCount = claim.otpTryCount + 1;
      const lockedOut = nextTryCount >= MAX_OTP_TRY;
      await this.db.instance
        .update(businessOwnerClaims)
        .set(
          lockedOut
            ? { otpTryCount: nextTryCount, otpCode: "", otpExpiry: new Date(0) }
            : { otpTryCount: nextTryCount },
        )
        .where(eq(businessOwnerClaims.businessId, businessId));
      if (lockedOut) throw new AppError(...ErrorDefinitions.Auth.TooManyOtpAttempts);
      throw new AppError(...ErrorDefinitions.Validation.WrongCode);
    }

    await this.db.instance.transaction(async (tx) => {
      const userId = await resolveOrCreateListingOwner(tx, { ownerPhone: phone });
      const updated = await tx
        .update(businessProfiles)
        .set({ ownerUserId: userId, contactPhone: phone })
        .where(
          and(
            eq(businessProfiles.id, businessId),
            isNull(businessProfiles.ownerUserId),
            isNull(businessProfiles.deletedAt),
          ),
        );
      if (mysqlAffectedRows(updated) === 0) {
        throw new AppError("این فروشگاه از قبل مالک دارد.", 409);
      }
      await tx.delete(businessOwnerClaims).where(eq(businessOwnerClaims.businessId, businessId));
    });

    await this.writeAudit(adminUserId, "BUSINESS_OWNER_CLAIM", "BUSINESS", businessId, { phone });
    return this.adminGetBusiness(businessId);
  }

  async adminUpdatePlatform(
    adminUserId: number,
    businessId: number,
    data: AdminUpdatePlatformBusinessSchemaType,
  ) {
    await this.requireUnownedBusiness(businessId);

    const supportPhone =
      data.supportPhone === undefined ? undefined : data.supportPhone?.trim() || null;
    const whatsappPhone =
      data.whatsappPhone === undefined ? undefined : data.whatsappPhone ? normalizeIranPhone(data.whatsappPhone) : null;
    if (supportPhone) await assertPhoneNotBlocked(this.db.instance, supportPhone);
    if (whatsappPhone) await assertPhoneNotBlocked(this.db.instance, whatsappPhone);
    if (data.logoPath !== undefined && !toStoredPublicPath(data.logoPath)) {
      throw new AppError("لوگو الزامی است.", 400);
    }

    let cityId: number | undefined;
    let provinceId: number | undefined;
    if (data.cityId != null) {
      const city = await this.requireCity(data.cityId);
      cityId = city.cityId;
      provinceId = city.provinceId;
    }

    const parentPatch = patchPayload({
      supportPhone,
      whatsappPhone,
      websiteUrl: data.websiteUrl,
      instagramUrl: data.instagramUrl,
      telegramUrl: data.telegramUrl,
      cityId,
      provinceId,
      latitude: data.latitude !== undefined ? toDecimalString(data.latitude) : undefined,
      longitude: data.longitude !== undefined ? toDecimalString(data.longitude) : undefined,
      address: data.address === undefined ? undefined : data.address?.trim() || null,
    });

    const childPatch: Record<string, unknown> = {};
    if (data.name !== undefined) childPatch.name = data.name.trim();
    if (data.description !== undefined) childPatch.description = data.description?.trim() || null;
    if (cityId != null && provinceId != null) {
      childPatch.cityId = cityId;
      childPatch.provinceId = provinceId;
    }
    if (data.address !== undefined) childPatch.address = data.address?.trim() || null;
    if (data.latitude !== undefined) childPatch.latitude = toDecimalString(data.latitude);
    if (data.longitude !== undefined) childPatch.longitude = toDecimalString(data.longitude);
    if (data.logoPath !== undefined) childPatch.logoPath = toStoredPublicPath(data.logoPath);
    if (data.coverPath !== undefined) childPatch.coverPath = toStoredPublicPath(data.coverPath);
    if (data.galleryPaths !== undefined) {
      childPatch.galleryPaths = normalizeGalleryPaths(data.galleryPaths);
    }
    if (data.videoPublicId !== undefined) childPatch.videoPublicId = data.videoPublicId || null;
    if (data.coverageProvinceIds !== undefined) childPatch.coverageProvinceIds = data.coverageProvinceIds;
    if (data.coverageNationwide !== undefined) childPatch.coverageNationwide = data.coverageNationwide;
    if (data.coverageExport !== undefined) childPatch.coverageExport = data.coverageExport;
    if (data.coverageNotes !== undefined) childPatch.coverageNotes = data.coverageNotes?.trim() || null;

    const kinds = ["PRODUCT", "INPUTS", "EQUIPMENT"] as const;
    const children = await Promise.all(kinds.map((kind) => this.findGoodsChild(kind, businessId)));
    const primaryIndex = children.findIndex((child) => child != null);
    if (primaryIndex < 0) throw new AppError("این فروشگاه فعالیتی برای ویرایش ندارد.", 404);
    const primaryKind = kinds[primaryIndex]!;
    const primaryChild = children[primaryIndex]!;
    const specialty = this.specialtyColumnsForKind(primaryKind, primaryChild, data);

    await this.db.instance.transaction(async (tx) => {
      if (Object.keys(parentPatch).length > 0) {
        await tx.update(businessProfiles).set(parentPatch).where(eq(businessProfiles.id, businessId));
      }
      for (const kind of kinds) {
        const child = await this.findGoodsChild(kind, businessId, tx);
        if (!child) continue;
        const patch = kind === primaryKind ? { ...childPatch, ...specialty } : childPatch;
        if (Object.keys(patch).length === 0) continue;
        const table = childBusinessProfileTable(kind);
        await tx.update(table).set(patch).where(eq(table.businessId, businessId));
      }
    });

    await this.writeAudit(adminUserId, "BUSINESS_PLATFORM_UPDATE", "BUSINESS", businessId, {
      name: data.name,
      supportPhone: supportPhone ?? null,
    });
    return this.adminGetBusiness(businessId);
  }

  async adminGetBusiness(businessId: number) {
    const [row] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const owner = row.ownerUserId == null
      ? undefined
      : (
          await this.db.instance
            .select({
              id: users.id,
              phone: users.phone,
              firstName: users.firstName,
              lastName: users.lastName,
            })
            .from(users)
            .where(eq(users.id, row.ownerUserId))
            .limit(1)
        )[0];

    const [claim] = row.ownerUserId == null
      ? await this.db.instance
          .select({ phone: businessOwnerClaims.phone })
          .from(businessOwnerClaims)
          .where(eq(businessOwnerClaims.businessId, businessId))
          .limit(1)
      : [];

    const [product, inputs, equipment] = await Promise.all([
      this.findGoodsChild("PRODUCT", businessId),
      this.findGoodsChild("INPUTS", businessId),
      this.findGoodsChild("EQUIPMENT", businessId),
    ]);

    const shell = await serializeBusinessShell(row, this.db.instance);
    const primary = product ?? inputs ?? equipment;
    const primaryKind = product ? "PRODUCT" : inputs ? "INPUTS" : equipment ? "EQUIPMENT" : null;
    const primaryMedia = primary ? await serializeChildMedia(primary) : null;
    const name = primary?.name || row.slug;

    const stacks = [
      product
        ? {
            kind: "PRODUCT" as const,
            name: product.name,
            status: product.status,
            logoPath: product.logoPath,
            coverPath: product.coverPath,
          }
        : null,
      inputs
        ? {
            kind: "INPUTS" as const,
            name: inputs.name,
            status: inputs.status,
            logoPath: inputs.logoPath,
            coverPath: inputs.coverPath,
          }
        : null,
      equipment
        ? {
            kind: "EQUIPMENT" as const,
            name: equipment.name,
            status: equipment.status,
            logoPath: equipment.logoPath,
            coverPath: equipment.coverPath,
          }
        : null,
    ].filter((stack): stack is NonNullable<typeof stack> => stack != null);

    return {
      ...shell,
      name,
      kind: primaryKind,
      description: primary?.description ?? null,
      latitude: primary?.latitude ?? shell.latitude,
      longitude: primary?.longitude ?? shell.longitude,
      coverageProvinceIds: parseStringArray(primary?.coverageProvinceIds).map(Number).filter((id) => id > 0),
      coverageNationwide: Boolean(primary?.coverageNationwide),
      coverageExport: Boolean(primary?.coverageExport),
      coverageNotes: primary?.coverageNotes ?? null,
      yearsOfExperience: primary?.yearsOfExperience ?? null,
      roles: parseStringArray(primary?.roles),
      activityCategories: parseStringArray(primary?.activityCategories),
      transactionTypes: parseStringArray(primary?.transactionTypes),
      cooperationTypes: parseStringArray(primary?.cooperationTypes),
      paymentTerms: parseStringArray(primary?.paymentTerms),
      interestTags: parseStringArray(primary?.interestTags),
      logoPath: primaryMedia?.logoPath ?? null,
      coverPath: primaryMedia?.coverPath ?? null,
      gallery: primaryMedia?.media.gallery ?? [],
      videoPublicId: primaryMedia?.videoPublicId ?? null,
      video: primaryMedia?.media.video ?? null,
      ownerPhone: owner?.phone ?? null,
      claimPhone: claim?.phone ?? null,
      ownerName: [owner?.firstName, owner?.lastName].filter(Boolean).join(" ") || null,
      kinds: stacks.map((stack) => stack.kind),
      stacks,
      product: product
        ? {
            name: product.name,
            status: product.status,
            logoPath: product.logoPath,
            coverPath: product.coverPath,
          }
        : null,
      inputs: inputs
        ? {
            name: inputs.name,
            status: inputs.status,
            logoPath: inputs.logoPath,
            coverPath: inputs.coverPath,
          }
        : null,
      equipment: equipment
        ? {
            name: equipment.name,
            status: equipment.status,
            logoPath: equipment.logoPath,
            coverPath: equipment.coverPath,
          }
        : null,
      media: primaryMedia?.media ?? {
        logoUrl: null,
        coverUrl: null,
        gallery: [],
        galleryUrls: [],
        videoPublicId: null,
        video: null,
      },
    };
  }

  /**
   * Undo a wrong goods-kind approval: remove the child stack, soft-delete its listings,
   * reject linked APPROVED applications so the owner can re-apply / be reprovisioned correctly.
   */
  async revokeBusinessKind(
    adminUserId: number,
    businessId: number,
    data: AdminRevokeBusinessKindSchemaType,
  ) {
    const goodsKind = assertGoodsBusinessKind(data.kind);
    const reason = data.reason.trim();

    const [parent] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!parent) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const child = await this.findGoodsChild(goodsKind, businessId);
    if (!child) {
      throw new AppError("این نوع فعالیت برای این کسب‌وکار ثبت نشده است.", 404);
    }

    const kindLabel =
      goodsKind === "PRODUCT" ? "محصول" : goodsKind === "INPUTS" ? "نهاده" : "تجهیزات";

    const result = await this.db.instance.transaction(async (tx) => {
      const { listings } = supplierListingStack(goodsKind);
      await tx
        .update(listings)
        .set({ status: "INACTIVE", deletedAt: new Date() })
        .where(and(eq(listings.businessId, businessId), isNull(listings.deletedAt)));

      const table = childBusinessProfileTable(goodsKind);
      await tx.delete(table).where(eq(table.businessId, businessId));

      if (parent.ownerUserId == null) return { rejectedCount: 0 };

      const rejectedApps = await tx
        .update(businessApplications)
        .set({
          status: "REJECTED",
          rejectReason: reason,
          reviewedBy: adminUserId,
          reviewedAt: new Date(),
          deletedAt: new Date(),
        })
        .where(
          and(
            eq(businessApplications.userId, parent.ownerUserId),
            eq(businessApplications.kind, goodsKind),
            eq(businessApplications.businessId, businessId),
            eq(businessApplications.status, "APPROVED"),
            isNull(businessApplications.deletedAt),
          ),
        );

      return { rejectedCount: mysqlAffectedRows(rejectedApps) };
    });

    await this.writeAudit(adminUserId, "BUSINESS_KIND_REVOKE", "BUSINESS", businessId, {
      kind: goodsKind,
      reason,
      rejectedApplications: result.rejectedCount,
    });

    if (parent.ownerUserId != null) await notificationServiceInstance.createForUser(parent.ownerUserId, {
      type: "BUSINESS_APPLICATION",
      title: `تأیید ${kindLabel} لغو شد`,
      message: reason,
      actionUrl: "/profile/business",
      metadata: { businessId, kind: goodsKind, action: "REVOKE_KIND", reason },
    });

    return this.adminGetBusiness(businessId);
  }

  /**
   * Soft-delete the whole supplier business (all stacks). Owner can re-apply afterward.
   * Prefer revokeBusinessKind when only one stack was approved by mistake.
   */
  async softDeleteBusiness(
    adminUserId: number,
    businessId: number,
    data: AdminSoftDeleteBusinessSchemaType,
  ) {
    const reason = data.reason.trim();

    const [parent] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!parent) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const goodsKinds = ["PRODUCT", "INPUTS", "EQUIPMENT"] as const;

    await this.db.instance.transaction(async (tx) => {
      for (const kind of goodsKinds) {
        const { listings } = supplierListingStack(kind);
        await tx
          .update(listings)
          .set({ status: "INACTIVE", deletedAt: new Date() })
          .where(and(eq(listings.businessId, businessId), isNull(listings.deletedAt)));

        const table = childBusinessProfileTable(kind);
        await tx.delete(table).where(eq(table.businessId, businessId));
      }

      if (parent.ownerUserId != null) {
        await tx
          .update(businessApplications)
          .set({
            status: "REJECTED",
            rejectReason: reason,
            reviewedBy: adminUserId,
            reviewedAt: new Date(),
            deletedAt: new Date(),
          })
          .where(
            and(
              eq(businessApplications.userId, parent.ownerUserId),
              isNull(businessApplications.deletedAt),
              or(
                eq(businessApplications.businessId, businessId),
                inArray(businessApplications.status, [...OPEN_APPLICATION_STATUSES]),
              ),
            ),
          );
      }

      await tx.delete(businessOwnerClaims).where(eq(businessOwnerClaims.businessId, businessId));

      await tx
        .update(businessProfiles)
        .set({
          status: "SUSPENDED",
          statusReason: reason,
          deletedAt: new Date(),
        })
        .where(eq(businessProfiles.id, businessId));
    });

    await this.writeAudit(adminUserId, "BUSINESS_SOFT_DELETE", "BUSINESS", businessId, {
      reason,
      ownerUserId: parent.ownerUserId,
    });

    if (parent.ownerUserId != null) await notificationServiceInstance.createForUser(parent.ownerUserId, {
      type: "BUSINESS_APPLICATION",
      title: "پروفایل تأمین‌کننده حذف شد",
      message: `${reason}\n\nدر صورت تمایل می‌توانید دوباره درخواست عضویت ثبت کنید.`,
      actionUrl: "/profile/business",
      metadata: { businessId, action: "SOFT_DELETE", reason },
    });

    return { id: businessId, deleted: true as const };
  }

  async suspendByOwnerUserId(ownerUserId: number) {
    await this.db.instance
      .update(businessProfiles)
      .set({ status: "SUSPENDED" })
      .where(and(eq(businessProfiles.ownerUserId, ownerUserId), isNull(businessProfiles.deletedAt)));
  }

  private async approveApplication(adminUserId: number, id: number) {
    const result = await this.db.instance.transaction(async (tx) => {
      const [application] = await tx
        .select()
        .from(businessApplications)
        .where(
          and(
            eq(businessApplications.id, id),
            eq(businessApplications.status, "PENDING"),
            isNull(businessApplications.deletedAt),
          ),
        )
        .limit(1);

      if (!application) throw new AppError("این درخواست در انتظار بررسی نیست.", 409);

      if ((application.kind as string) === "SERVICE") {
        throw new AppError("درخواست خدمات‌دهنده دیگر از این مسیر تأیید نمی‌شود.", 400);
      }

      if (!toStoredPublicPath(application.logoPath)) {
        throw new AppError("لوگو الزامی است.", 400);
      }

      const kindPayload = parseKindPayload(application.kind, application.kindPayload);
      const registrationIdentity = extractRegistrationIdentity(kindPayload);
      if (registrationIdentity) {
        await assertNationalIdAvailableForUser(
          this.db.instance,
          registrationIdentity.nationalId,
          application.userId,
        );
      }
      let parent = await this.findParentByOwner(application.userId, tx);

      if (!parent) {
        const slug = await this.allocateSlug(tx, application.displayName);
        const [inserted] = await tx
          .insert(businessProfiles)
          .values({
            ownerUserId: application.userId,
            slug,
            contactPhone: application.contactPhone,
            whatsappPhone: application.whatsappPhone,
            websiteUrl: application.websiteUrl,
            instagramUrl: application.instagramUrl,
            telegramUrl: application.telegramUrl,
            provinceId: application.provinceId,
            cityId: application.cityId,
            latitude: application.latitude,
            longitude: application.longitude,
            address: application.address,
            status: "ACTIVE",
            // Raised to verified in this transaction when registration included identity.
            trustLevel: TRUST_LEVEL.BASE,
            publishedAt: new Date(),
          })
          .$returningId();
        const [created] = await tx.select().from(businessProfiles).where(eq(businessProfiles.id, inserted.id)).limit(1);
        parent = created!;
      } else {
        const parentPatch = patchPayload(mergeParentContactPatch(parent, application));
        if (Object.keys(parentPatch).length > 0) {
          await tx.update(businessProfiles).set(parentPatch).where(eq(businessProfiles.id, parent.id));
          const [refreshed] = await tx.select().from(businessProfiles).where(eq(businessProfiles.id, parent.id)).limit(1);
          if (refreshed) parent = refreshed;
        }
      }

      const existingChild = await this.findGoodsChild(
        assertGoodsBusinessKind(application.kind),
        parent.id,
        tx,
      );
      if (existingChild) throw new AppError("این نوع فعالیت قبلاً برای این کسب‌وکار فعال است.", 409);

      await this.insertChild(tx, application.kind, parent.id, kindPayload, {
        name: application.displayName,
        description: application.description,
        provinceId: application.provinceId,
        cityId: application.cityId,
        latitude: application.latitude,
        longitude: application.longitude,
        address: application.address,
        ...childMediaColumnsFromApplication(application),
      });

      if (registrationIdentity) {
        await grantRegistrationTrust(tx, {
          domain: "GOODS",
          profileId: parent.id,
          userId: application.userId,
          reviewerId: adminUserId,
          identity: registrationIdentity,
        });
      } else if (kindPayload.adminUnlocked) {
        await tx
          .update(businessProfiles)
          .set({ trustLevel: TRUST_LEVEL.VERIFIED })
          .where(eq(businessProfiles.id, parent.id));
      }

      const stamp = await tx
        .update(businessApplications)
        .set({
          status: "APPROVED",
          businessId: parent.id,
          reviewedBy: adminUserId,
          reviewedAt: new Date(),
          rejectReason: null,
        })
        .where(and(eq(businessApplications.id, id), eq(businessApplications.status, "PENDING")));

      if (mysqlAffectedRows(stamp) === 0) {
        throw new AppError("این درخواست در انتظار بررسی نیست.", 409);
      }

      return { application, parent };
    });

    await this.writeAudit(adminUserId, "BUSINESS_APPLICATION_REVIEW", "BUSINESS", result.parent.id, {
      applicationId: id,
      action: "APPROVE",
      kind: result.application.kind,
    });

    await notificationServiceInstance.createForUser(result.application.userId, {
      type: "BUSINESS_APPLICATION",
      title: "درخواست کسب‌وکار تأیید شد",
      message: "پروفایل کسب‌وکار شما فعال شد.",
      actionUrl: "/profile/business",
      metadata: { applicationId: id, businessId: result.parent.id, kind: result.application.kind },
    });

    return serializeApplication(result.application);
  }

  private async insertChild(
    tx: DbOrTx,
    kind: BusinessKind,
    businessId: number,
    payload: KindPayload,
    identity: {
      name: string;
      description?: string | null;
      provinceId?: number | null;
      cityId?: number | null;
      latitude?: string | number | null;
      longitude?: string | number | null;
      address?: string | null;
      logoPath?: string | null;
      coverPath?: string | null;
      galleryPaths?: string[];
      videoPublicId?: string | null;
    },
  ) {
    const base = {
      businessId,
      status: "ACTIVE" as const,
      name: identity.name.trim(),
      description: identity.description?.trim() || null,
      provinceId: identity.provinceId ?? null,
      cityId: identity.cityId ?? null,
      latitude: identity.latitude != null ? String(identity.latitude) : null,
      longitude: identity.longitude != null ? String(identity.longitude) : null,
      address: identity.address?.trim() || null,
      logoPath: identity.logoPath ?? null,
      coverPath: identity.coverPath ?? null,
      galleryPaths: identity.galleryPaths ?? [],
      videoPublicId: identity.videoPublicId ?? null,
    };

    const columns = this.goodsChildColumnsFromPayload(payload as GoodsKindPayload);
    const values = { ...base, ...columns };
    if (kind === "PRODUCT") {
      await tx.insert(productBusinessProfiles).values(values);
      return;
    }
    if (kind === "INPUTS") {
      await tx.insert(inputsBusinessProfiles).values(values);
      return;
    }
    await tx.insert(childBusinessProfileTable("EQUIPMENT")).values(values);
  }

  private specialtyColumnsForKind(
    kind: GoodsBusinessKind,
    child: ChildRow,
    data: AdminUpdatePlatformBusinessSchemaType,
  ) {
    const touched =
      data.roles !== undefined ||
      data.activityCategories !== undefined ||
      data.transactionTypes !== undefined ||
      data.cooperationTypes !== undefined ||
      data.paymentTerms !== undefined ||
      data.interestTags !== undefined ||
      data.yearsOfExperience !== undefined;
    if (!touched) return {};

    const payload = {
      schemaVersion: 1 as const,
      roles: data.roles ?? parseStringArray(child.roles),
      activityCategories: data.activityCategories ?? parseStringArray(child.activityCategories),
      transactionTypes: data.transactionTypes ?? parseStringArray(child.transactionTypes),
      cooperationTypes: data.cooperationTypes ?? parseStringArray(child.cooperationTypes),
      paymentTerms: data.paymentTerms ?? parseStringArray(child.paymentTerms),
      coverageProvinceIds:
        data.coverageProvinceIds ??
        parseStringArray(child.coverageProvinceIds).map(Number).filter((id) => id > 0),
      coverageNationwide: data.coverageNationwide ?? Boolean(child.coverageNationwide),
      coverageExport: data.coverageExport ?? Boolean(child.coverageExport),
      coverageNotes: data.coverageNotes === undefined ? child.coverageNotes : data.coverageNotes,
      yearsOfExperience:
        data.yearsOfExperience === undefined ? child.yearsOfExperience : data.yearsOfExperience,
      interestTags: data.interestTags ?? parseStringArray(child.interestTags),
    };

    let parsed: GoodsKindPayload;
    try {
      parsed = parseKindPayload(kind, payload);
    } catch (error) {
      const message =
        error && typeof error === "object" && "issues" in error
          ? (error as { issues: Array<{ message?: string }> }).issues[0]?.message
          : null;
      throw new AppError(message || "اطلاعات فعالیت نامعتبر است.", 400);
    }
    return this.goodsChildColumnsFromPayload(parsed);
  }

  private goodsChildColumnsFromPayload(payload: GoodsKindPayload) {
    return {
      roles: parseSupplierRoles(payload.roles),
      activityCategories: payload.activityCategories,
      transactionTypes: payload.transactionTypes,
      cooperationTypes: payload.cooperationTypes,
      paymentTerms: payload.paymentTerms,
      coverageProvinceIds: payload.coverageProvinceIds,
      coverageNationwide: payload.coverageNationwide,
      coverageExport: payload.coverageExport,
      coverageNotes: payload.coverageNotes ?? null,
      capacityAmount: payload.capacityAmount != null ? toDecimalString(payload.capacityAmount) : null,
      capacityUnit: payload.capacityUnit ?? null,
      capacityPeriod: payload.capacityPeriod ?? null,
      yearsOfExperience: payload.yearsOfExperience ?? null,
      interestTags: payload.interestTags,
    };
  }


  private introColumns(
    data: CreateBusinessApplicationSchemaType,
    city: ResolvedCity | null,
  ) {
    return {
      displayName: data.displayName,
      description: data.description ?? null,
      contactPhone: data.contactPhone,
      whatsappPhone: data.whatsappPhone ?? null,
      websiteUrl: data.websiteUrl ?? null,
      instagramUrl: data.instagramUrl ?? null,
      telegramUrl: data.telegramUrl ?? null,
      cityId: city?.cityId ?? null,
      provinceId: city?.provinceId ?? null,
      latitude: toDecimalString(data.latitude) ?? null,
      longitude: toDecimalString(data.longitude) ?? null,
      address: data.address ?? null,
      logoPath: data.logoPath,
      coverPath: data.coverPath ?? null,
      galleryPaths: data.galleryPaths ?? [],
      videoPublicId: data.videoPublicId ?? null,
    };
  }

  private assertHomeCityForApplication(
    _kind: BusinessKind,
    cityId: number | null | undefined,
    _kindPayload: unknown,
  ) {
    if (cityId == null) {
      throw new AppError("انتخاب شهر الزامی است.", 400);
    }
  }

  private async assertCanApply(userId: number, kind: BusinessKind, exceptId?: number) {
    const open = await this.db.instance
      .select({ id: businessApplications.id })
      .from(businessApplications)
      .where(
        and(
          eq(businessApplications.userId, userId),
          eq(businessApplications.kind, kind),
          inArray(businessApplications.status, [...OPEN_APPLICATION_STATUSES]),
          isNull(businessApplications.deletedAt),
          exceptId ? sql`${businessApplications.id} <> ${exceptId}` : undefined,
        ),
      )
      .limit(1);
    if (open[0]) throw new AppError("برای این نوع فعالیت درخواست باز دارید.", 409);

    const parent = await this.findParentByOwner(userId);
    if (parent) {
      const child = await this.findGoodsChild(assertGoodsBusinessKind(kind), parent.id);
      if (child) throw new AppError("این نوع فعالیت قبلاً برای کسب‌وکار شما فعال است.", 409);
    }
  }

  private async requireOwnedApplication(userId: number, id: number) {
    const [row] = await this.db.instance
      .select()
      .from(businessApplications)
      .where(
        and(eq(businessApplications.id, id), eq(businessApplications.userId, userId), isNull(businessApplications.deletedAt)),
      )
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async requireUnownedBusiness(businessId: number) {
    const [row] = await this.db.instance
      .select({ id: businessProfiles.id, ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (row.ownerUserId != null) throw new AppError("این فروشگاه از قبل مالک دارد.", 409);
    return row;
  }

  async findParentByOwner(ownerUserId: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.ownerUserId, ownerUserId), isNull(businessProfiles.deletedAt)))
      .orderBy(asc(businessProfiles.id))
      .limit(1);
    return row ?? null;
  }

  /** The owned store that already has this kind. Falls back to the oldest store. */
  async findOwnedBusinessForKind(ownerUserId: number, kind: BusinessKind, tx: DbOrTx = this.db.instance) {
    const goodsKind = assertGoodsBusinessKind(kind);
    const parents = await tx
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.ownerUserId, ownerUserId), isNull(businessProfiles.deletedAt)))
      .orderBy(asc(businessProfiles.id));
    for (const parent of parents) {
      const child = await this.findGoodsChild(goodsKind, parent.id, tx);
      if (child) return parent;
    }
    return parents[0] ?? null;
  }

  private async listOwnedBusinessCards(ownerUserId: number) {
    const parents = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.ownerUserId, ownerUserId), isNull(businessProfiles.deletedAt)))
      .orderBy(asc(businessProfiles.id));

    return Promise.all(
      parents.map(async (parent) => {
        const [product, inputs, equipment, shell] = await Promise.all([
          this.findGoodsChild("PRODUCT", parent.id),
          this.findGoodsChild("INPUTS", parent.id),
          this.findGoodsChild("EQUIPMENT", parent.id),
          serializeBusinessShell(parent, this.db.instance),
        ]);
        const card = (child: ChildRow | null) =>
          child
            ? { name: child.name, status: child.status, logoPath: child.logoPath }
            : null;
        return {
          ...shell,
          name: product?.name || inputs?.name || equipment?.name || parent.slug,
          product: card(product),
          inputs: card(inputs),
          equipment: card(equipment),
        };
      }),
    );
  }

  private async requireOwnedParent(ownerUserId: number, businessId?: number) {
    if (businessId == null) return this.requireParentByOwner(ownerUserId);
    const [row] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.ownerUserId, ownerUserId),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    return row;
  }

  private async requireParentByOwner(ownerUserId: number) {
    const row = await this.findParentByOwner(ownerUserId);
    if (!row) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    return row;
  }

  async findGoodsChild(kind: GoodsBusinessKind, businessId: number, tx: DbOrTx = this.db.instance): Promise<ChildRow | null> {
    const table = childBusinessProfileTable(kind);
    const [row] = await tx.select().from(table).where(eq(table.businessId, businessId)).limit(1);
    return (row as ChildRow | undefined) ?? null;
  }

  /** @deprecated Prefer findGoodsChild */
  async findChild(kind: BusinessKind, businessId: number, tx: DbOrTx = this.db.instance): Promise<ChildRow | null> {
    return this.findGoodsChild(assertGoodsBusinessKind(kind), businessId, tx);
  }

  async requireActiveChild(kind: BusinessKind, businessId: number, tx: DbOrTx = this.db.instance) {
    const [parent] = await tx
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!parent || parent.status !== "ACTIVE") throw new AppError("کسب‌وکار فعال نیست.", 400);

    const goodsKind = assertGoodsBusinessKind(kind);
    const child = await this.findGoodsChild(goodsKind, businessId, tx);
    if (!child || child.status !== "ACTIVE") {
      const message =
        goodsKind === "PRODUCT"
          ? "این کسب‌وکار تامین‌کننده محصول فعال نیست."
          : goodsKind === "INPUTS"
            ? "این کسب‌وکار تامین‌کننده نهاده فعال نیست."
            : "این کسب‌وکار تأمین‌کننده تجهیزات فعال نیست.";
      throw new AppError(message, 400);
    }
    return { parent, child };
  }

  private async requireCity(cityId: number) {
    const city = await locationServiceInstance.resolveCity(this.db.instance, cityId);
    if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);
    return city;
  }

  private async allocateSlug(tx: DbOrTx, name: string) {
    for (let i = 0; i < 8; i += 1) {
      const candidate = slugify(name, "biz") + (i === 0 ? "" : `-${i + 1}`);
      const [existing] = await tx
        .select({ id: businessProfiles.id })
        .from(businessProfiles)
        .where(eq(businessProfiles.slug, candidate))
        .limit(1);
      if (!existing) return candidate;
    }
    return slugify(name, "biz");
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

export const businessServiceInstance = new BusinessService(dbServiceInstance);
