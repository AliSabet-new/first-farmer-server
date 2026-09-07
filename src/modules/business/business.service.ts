import { and, count, desc, eq, gte, inArray, isNull, like, or, sql } from "drizzle-orm";

import {
  auditLogs,
  businessApplications,
  businessProfiles,
  cities,
  inputsBusinessProfiles,
  productBusinessProfiles,
  serviceBusinessProfiles,
  users,
} from "@/config";
import { ErrorDefinitions, patchPayload, parseStringArray, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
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
  AdminProvisionBusinessSchemaType,
  AdminReviewApplicationSchemaType,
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
  isServiceKindPayload,
  parseKindPayload,
  type GoodsKindPayload,
  type KindPayload,
  type ServiceKindPayload,
} from "@modules/business/business-kind.registry";
import { parseSupplierRoles } from "@modules/business/supplier-specialty-form";
import { resolveSupplierRoleFilterCandidates, supplierRoleMembershipWhere } from "@modules/business/supplier-role-filter.utils";
import { resolveOrCreateListingOwner } from "@modules/admin/listings/admin-listing-owner.utils";
import {
  assertGoodsBusinessKind,
  childBusinessProfileTable,
  supplierListingsTableName,
} from "@modules/supply/supply-kind.utils";
import { normalizeIranPhone } from "@/common/utils/phone";
import { normalizeGalleryPaths } from "@modules/business/business-child-media.utils";
import { videoServiceInstance } from "@modules/video";
import { getServiceCategoryConfig, serviceCategoriesRequireHomeCity } from "@/config/schema/service-category.registry";
import type { ServiceCategory } from "@/config/schema/enums";

function mysqlAffectedRows(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  if (!header || typeof header !== "object") return 0;
  const row = header as { affectedRows?: number; rowsAffected?: number };
  return Number(row.affectedRows ?? row.rowsAffected ?? 0);
}

const OPEN_APPLICATION_STATUSES = ["DRAFT", "PENDING", "CHANGES_REQUESTED"] as const;

function defaultAdminKindPayload(kind: BusinessKind) {
  if (kind === "SERVICE") {
    return {
      schemaVersion: 1 as const,
      categories: ["DRONE"] as ServiceCategory[],
      coverageProvinceIds: [] as number[],
      coverageNationwide: true,
      presenceSharingEnabled: false,
      interestTags: [] as string[],
      specialtyPayload: {} as Record<string, unknown>,
    };
  }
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
type ServiceChildRow = typeof serviceBusinessProfiles.$inferSelect;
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

async function serializeServiceChild(row: ServiceChildRow | null, db: DbOrTx = dbServiceInstance.instance) {
  if (!row) return null;
  const galleryPaths = normalizeGalleryPaths(row.galleryPaths);
  const logoPath = toStoredPublicPath(row.logoPath);
  const coverPath = toStoredPublicPath(row.coverPath);
  const video = await videoServiceInstance.getOptionalByPublicId(row.videoPublicId);
  const labels = await locationServiceInstance.getLabelsByCityIds(db, row.cityId != null ? [row.cityId] : []);
  const location = row.cityId != null ? labels.get(row.cityId) : undefined;
  const categories = parseStringArray(row.categories) as ServiceCategory[];
  const coverageProvinceIds = Array.isArray(row.coverageProvinceIds)
    ? row.coverageProvinceIds
    : parseStringArray(row.coverageProvinceIds)
        .map(Number)
        .filter((n) => Number.isFinite(n));

  return {
    businessId: row.businessId,
    status: row.status,
    categories,
    categoryMeta: categories.map((id) => {
      try {
        return getServiceCategoryConfig(id);
      } catch {
        return { id, slug: id.toLowerCase(), labelFa: id, locationPolicy: "STATIC" as const };
      }
    }),
    coverageProvinceIds,
    coverageNationwide: row.coverageNationwide,
    coverageNotes: row.coverageNotes ?? null,
    defaultServiceRadiusKm: row.defaultServiceRadiusKm ?? null,
    presenceSharingEnabled: row.presenceSharingEnabled,
    yearsOfExperience: row.yearsOfExperience ?? null,
    interestTags: parseStringArray(row.interestTags),
    specialtyPayload:
      row.specialtyPayload && typeof row.specialtyPayload === "object" ? row.specialtyPayload : {},
    name: row.name,
    description: row.description ?? null,
    logoPath,
    coverPath,
    logoUrl: toPublicUrl(logoPath),
    galleryPaths,
    videoPublicId: row.videoPublicId ?? null,
    media: {
      logoUrl: toPublicUrl(logoPath),
      coverUrl: toPublicUrl(coverPath),
      gallery: galleryPaths.map((path) => ({ path, url: toPublicUrl(path)! })),
      galleryUrls: galleryPaths.map((path) => toPublicUrl(path)!),
      videoPublicId: video?.publicId ?? null,
      video,
    },
    provinceId: row.provinceId ?? null,
    cityId: row.cityId ?? null,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    address: row.address ?? null,
    addressLine: row.address ?? null,
    cityName: location?.cityName ?? null,
    provinceName: location?.provinceName ?? null,
    locationLabel: location?.label ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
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
    contactPhone: row.contactPhone ?? null,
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
    parseKindPayload(existing.kind, existing.kindPayload);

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

  async getMine(userId: number) {
    const parent = await this.findParentByOwner(userId);
    if (!parent) return { business: null, product: null, inputs: null, equipment: null, service: null };

    const [product, inputs, equipment, service] = await Promise.all([
      this.findGoodsChild("PRODUCT", parent.id),
      this.findGoodsChild("INPUTS", parent.id),
      this.findGoodsChild("EQUIPMENT", parent.id),
      this.findServiceChild(parent.id),
    ]);

    return {
      business: await serializeBusinessShell(parent, this.db.instance),
      product: await serializeChild(product, this.db.instance),
      inputs: await serializeChild(inputs, this.db.instance),
      equipment: await serializeChild(equipment, this.db.instance),
      service: await serializeServiceChild(service, this.db.instance),
    };
  }

  async patchMine(userId: number, data: PatchMyBusinessSchemaType) {
    const parent = await this.requireParentByOwner(userId);
    if (parent.status === "SUSPENDED") throw new AppError("این کسب‌وکار مسدود است.", 403);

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

    return this.getMine(userId);
  }

  async patchChild(userId: number, kind: BusinessKind, data: PatchBusinessChildSchemaType) {
    const parent = await this.requireParentByOwner(userId);
    if (parent.status === "SUSPENDED") throw new AppError("این کسب‌وکار مسدود است.", 403);

    if (kind === "SERVICE") {
      return this.patchServiceChild(userId, parent.id, data);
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
      payload.logoPath = toStoredPublicPath(data.logoPath);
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

    return this.getMine(userId);
  }

  private async patchServiceChild(userId: number, businessId: number, data: PatchBusinessChildSchemaType) {
    const child = await this.findServiceChild(businessId);
    if (!child) throw new AppError("این نوع فعالیت هنوز تأیید نشده است.", 404);

    const payload: Record<string, unknown> = {};
    if (data.status) payload.status = data.status;
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.description !== undefined) payload.description = data.description?.trim() || null;
    if (data.kindPayload !== undefined) {
      const parsed = parseKindPayload("SERVICE", data.kindPayload) as ServiceKindPayload;
      Object.assign(payload, this.serviceChildColumnsFromPayload(parsed));
    }
    if (data.coverageProvinceIds !== undefined) payload.coverageProvinceIds = data.coverageProvinceIds;
    if (data.coverageNationwide !== undefined) payload.coverageNationwide = data.coverageNationwide;
    if (data.coverageNotes !== undefined) payload.coverageNotes = data.coverageNotes?.trim() || null;
    if (data.cityId != null) {
      const city = await this.requireCity(data.cityId);
      payload.cityId = city.cityId;
      payload.provinceId = city.provinceId;
    }
    if (data.latitude !== undefined) payload.latitude = toDecimalString(data.latitude);
    if (data.longitude !== undefined) payload.longitude = toDecimalString(data.longitude);
    if (data.address !== undefined) payload.address = data.address?.trim() || null;
    if (data.logoPath !== undefined) payload.logoPath = toStoredPublicPath(data.logoPath);
    if (data.coverPath !== undefined) payload.coverPath = toStoredPublicPath(data.coverPath);
    if (data.galleryPaths !== undefined) {
      payload.galleryPaths = data.galleryPaths
        .map((path) => toStoredPublicPath(path))
        .filter((path): path is string => Boolean(path));
    }
    if (data.videoPublicId !== undefined) payload.videoPublicId = data.videoPublicId || null;

    if (Object.keys(payload).length > 0) {
      await this.db.instance
        .update(serviceBusinessProfiles)
        .set(payload)
        .where(eq(serviceBusinessProfiles.businessId, businessId));
    }

    return this.getMine(userId);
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
        AND listing.deleted_at IS NULL
    )`;

    const listingCountExpr = sql<number>`(
      SELECT COUNT(*) FROM ${sql.raw(listingsTable)} AS listing
      WHERE listing.business_id = ${businessProfiles.id}
        AND listing.status = 'ACTIVE'
        AND listing.deleted_at IS NULL
    )`;

    const roleWhere = roleCandidates ? supplierRoleMembershipWhere(child.roles, roleCandidates) : undefined;

    const where = and(
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      eq(child.status, "ACTIVE"),
      cityId ? eq(child.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      verifiedOnly ? gte(businessProfiles.trustLevel, 2) : undefined,
      roleWhere,
      hasProductsOnly ? hasProductsExists : undefined,
      needle ? like(child.name, `%${needle}%`) : undefined,
    );

    const orderBy =
      sort === "rating"
        ? [desc(businessProfiles.trustLevel), desc(businessProfiles.trustScore), desc(businessProfiles.id)]
        : sort === "products"
          ? [desc(listingCountExpr), desc(businessProfiles.id)]
          : sort === "experience"
            ? [desc(child.yearsOfExperience), desc(businessProfiles.id)]
            : sort === "newest"
              ? [desc(businessProfiles.publishedAt), desc(businessProfiles.id)]
              : [desc(businessProfiles.publishedAt), desc(businessProfiles.id)];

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
      .where(and(eq(businessProfiles.slug, slug), eq(businessProfiles.status, "ACTIVE"), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!parent) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const child = await this.findGoodsChild(goodsKind, parent.id);
    if (!child || child.status !== "ACTIVE") throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const shell = await serializeBusinessShell(parent, this.db.instance);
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
      .select()
      .from(businessApplications)
      .where(and(eq(businessApplications.id, id), isNull(businessApplications.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return serializeApplication(row);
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
      logoPath: data.logoPath !== undefined ? toStoredPublicPath(data.logoPath) : undefined,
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

    if (existing.status === "APPROVED" && existing.businessProfileId != null) {
      await this.syncApprovedBusinessFromApplication(existing.businessProfileId, kind, {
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
            ? toDecimalString(data.latitude)
            : existing.latitude != null
              ? String(existing.latitude)
              : null,
        longitude:
          data.longitude !== undefined
            ? toDecimalString(data.longitude)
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

    if (kind === "SERVICE") {
      await this.db.instance
        .update(serviceBusinessProfiles)
        .set({
          ...childBase,
          ...this.serviceChildColumnsFromPayload(fields.kindPayload as ServiceKindPayload),
        })
        .where(eq(serviceBusinessProfiles.businessId, businessId));
      return;
    }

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
            like(businessApplications.displayName, `%${needle}%`),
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

    return {
      data: rows.map((row) => ({
        ...serializeApplication(row.application),
        ownerPhone: row.ownerPhone,
      })),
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
      ? query.kind === "SERVICE"
        ? await this.findServiceChild(parent.id)
        : await this.findGoodsChild(assertGoodsBusinessKind(query.kind), parent.id)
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
    const kindPayload = parseKindPayload(data.kind, data.kindPayload ?? defaultAdminKindPayload(data.kind));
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
      logoPath: data.logoPath ?? null,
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

    await this.db.instance.update(businessProfiles).set({ status: data.status }).where(eq(businessProfiles.id, businessId));

    await this.writeAudit(adminUserId, "BUSINESS_SUSPEND", "BUSINESS", businessId, {
      status: data.status,
      reason: data.reason ?? null,
    });

    return this.db.instance
      .select()
      .from(businessProfiles)
      .where(eq(businessProfiles.id, businessId))
      .limit(1)
      .then((r) => r[0]);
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

      const kindPayload = parseKindPayload(application.kind, application.kindPayload);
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

      const existingChild =
        application.kind === "SERVICE"
          ? await this.findServiceChild(parent.id, tx)
          : await this.findGoodsChild(assertGoodsBusinessKind(application.kind), parent.id, tx);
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
      type: result.application.kind === "SERVICE" ? "SERVICE_APPLICATION" : "BUSINESS_APPLICATION",
      title: "درخواست کسب‌وکار تأیید شد",
      message:
        result.application.kind === "SERVICE"
          ? "پروفایل خدمات‌دهنده شما فعال شد."
          : "پروفایل کسب‌وکار شما فعال شد.",
      actionUrl: result.application.kind === "SERVICE" ? "/profile/business?stack=SERVICE" : "/profile/business",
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

    if (kind === "SERVICE" || isServiceKindPayload(payload)) {
      const servicePayload = payload as ServiceKindPayload;
      await tx.insert(serviceBusinessProfiles).values({
        ...base,
        ...this.serviceChildColumnsFromPayload(servicePayload),
      });
      return;
    }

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

  private serviceChildColumnsFromPayload(payload: ServiceKindPayload) {
    return {
      categories: payload.categories,
      coverageProvinceIds: payload.coverageProvinceIds,
      coverageNationwide: payload.coverageNationwide,
      coverageNotes: payload.coverageNotes ?? null,
      defaultServiceRadiusKm: payload.defaultServiceRadiusKm ?? null,
      presenceSharingEnabled: Boolean(payload.presenceSharingEnabled),
      yearsOfExperience: payload.yearsOfExperience ?? null,
      interestTags: payload.interestTags,
      specialtyPayload: payload.specialtyPayload ?? {},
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
      logoPath: data.logoPath ?? null,
      coverPath: data.coverPath ?? null,
      galleryPaths: data.galleryPaths ?? [],
      videoPublicId: data.videoPublicId ?? null,
    };
  }

  private assertHomeCityForApplication(
    kind: BusinessKind,
    cityId: number | null | undefined,
    kindPayload: unknown,
  ) {
    if (kind !== "SERVICE") {
      if (cityId == null) {
        throw new AppError("انتخاب شهر الزامی است.", 400);
      }
      return;
    }
    const categories = Array.isArray((kindPayload as { categories?: unknown } | null)?.categories)
      ? ((kindPayload as { categories: string[] }).categories ?? [])
      : [];
    if (serviceCategoriesRequireHomeCity(categories) && cityId == null) {
      throw new AppError("برای این دسته خدمات انتخاب شهر الزامی است.", 400);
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
      const child =
        kind === "SERVICE"
          ? await this.findServiceChild(parent.id)
          : await this.findGoodsChild(assertGoodsBusinessKind(kind), parent.id);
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

  async findParentByOwner(ownerUserId: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.ownerUserId, ownerUserId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    return row ?? null;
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

  /** @deprecated Prefer findGoodsChild / findServiceChild */
  async findChild(kind: BusinessKind, businessId: number, tx: DbOrTx = this.db.instance): Promise<ChildRow | null> {
    if (kind === "SERVICE") return null;
    return this.findGoodsChild(assertGoodsBusinessKind(kind), businessId, tx);
  }

  async findServiceChild(businessId: number, tx: DbOrTx = this.db.instance): Promise<ServiceChildRow | null> {
    const [row] = await tx
      .select()
      .from(serviceBusinessProfiles)
      .where(eq(serviceBusinessProfiles.businessId, businessId))
      .limit(1);
    return row ?? null;
  }

  async requireActiveChild(kind: BusinessKind, businessId: number, tx: DbOrTx = this.db.instance) {
    const [parent] = await tx
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!parent || parent.status !== "ACTIVE") throw new AppError("کسب‌وکار فعال نیست.", 400);

    if (kind === "SERVICE") {
      const child = await this.findServiceChild(businessId, tx);
      if (!child || child.status !== "ACTIVE") {
        throw new AppError("این کسب‌وکار ارائه‌دهنده خدمات فعال نیست.", 400);
      }
      return { parent, child };
    }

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

  async requireActiveServiceBusiness(ownerUserId: number) {
    const parent = await this.requireParentByOwner(ownerUserId);
    if (parent.status === "SUSPENDED") throw new AppError("این کسب‌وکار مسدود است.", 403);
    if (parent.status !== "ACTIVE") throw new AppError("کسب‌وکار فعال نیست.", 400);
    const child = await this.findServiceChild(parent.id);
    if (!child || child.status !== "ACTIVE") {
      throw new AppError("پروفایل خدمات‌دهنده فعال نیست.", 400);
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
