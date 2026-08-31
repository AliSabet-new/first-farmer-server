import { and, count, desc, eq, gte, inArray, isNull, like, or, sql } from "drizzle-orm";

import {
  auditLogs,
  businessApplications,
  businessProfiles,
  cities,
  inputsBusinessProfiles,
  productBusinessProfiles,
  users,
} from "@/config";
import { ErrorDefinitions, patchPayload, parseStringArray, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { slugify } from "@/common/utils/slug";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance, type ResolvedCity } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { videoServiceInstance } from "@modules/video";

import {
  coerceKindPayloadRaw,
  parseKindPayload,
  type KindPayload,
} from "@modules/business/business-kind.registry";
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
import type { BusinessKind } from "@/config/schema/enums";
import { parseSupplierRoles } from "@modules/business/supplier-specialty-form";
import { resolveOrCreateListingOwner } from "@modules/admin/listings/admin-listing-owner.utils";
import { normalizeIranPhone } from "@/common/utils/phone";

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

function serializeChild(row: ChildRow | null) {
  if (!row) return null;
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

function toStoredPublicPath(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  let path = raw.trim().replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
  const publicIdx = path.indexOf("public/");
  if (publicIdx >= 0) path = path.slice(publicIdx);
  if (!path.startsWith("public/")) path = `public/${path}`;
  return path;
}

function toPublicUrl(raw?: string | null): string | null {
  const stored = toStoredPublicPath(raw);
  return stored ? `/${stored}` : null;
}

function mergeParentContactPatch(
  parent: ParentRow,
  application: Pick<
    ApplicationRow,
    "contactPhone" | "whatsappPhone" | "websiteUrl" | "instagramUrl" | "telegramUrl"
  >,
) {
  return patchPayload({
    contactPhone: parent.contactPhone ? undefined : application.contactPhone,
    whatsappPhone: parent.whatsappPhone ? undefined : application.whatsappPhone,
    websiteUrl: parent.websiteUrl ? undefined : application.websiteUrl,
    instagramUrl: parent.instagramUrl ? undefined : application.instagramUrl,
    telegramUrl: parent.telegramUrl ? undefined : application.telegramUrl,
  });
}

async function serializeParent(row: ParentRow, db: DbOrTx) {
  const galleryPaths = parseStringArray(row.galleryPaths)
    .map((path) => toStoredPublicPath(path))
    .filter((path): path is string => Boolean(path));
  const logoPath = toStoredPublicPath(row.logoPath);
  const coverPath = toStoredPublicPath(row.coverPath);
  const labels = await locationServiceInstance.getLabelsByCityIds(
    db,
    row.cityId != null ? [row.cityId] : [],
  );
  const location = row.cityId != null ? labels.get(row.cityId) : undefined;
  const gallery = galleryPaths.map((path) => ({
    path,
    url: toPublicUrl(path)!,
  }));
  const video = await videoServiceInstance.getForEntity("BUSINESS", row.id);

  return {
    ...row,
    addressLine: row.address ?? null,
    contactPhone: row.contactPhone ?? null,
    whatsappPhone: row.whatsappPhone ?? null,
    websiteUrl: row.websiteUrl ?? null,
    instagramUrl: row.instagramUrl ?? null,
    telegramUrl: row.telegramUrl ?? null,
    logoPath,
    coverPath,
    logoUrl: toPublicUrl(logoPath),
    galleryPaths,
    videoPublicId: video?.publicId ?? null,
    cityName: location?.cityName ?? null,
    provinceName: location?.provinceName ?? null,
    locationLabel: location?.label ?? null,
    media: {
      gallery,
      galleryUrls: gallery.map((item) => item.url),
      videoPublicId: video?.publicId ?? null,
      video,
    },
  };
}

export class BusinessService {
  constructor(private readonly db: DBService) {}

  async createApplication(userId: number, data: CreateBusinessApplicationSchemaType) {
    await this.assertCanApply(userId, data.kind);
    const city = await this.requireCity(data.cityId);
    const kindPayload = parseKindPayload(data.kind, data.kindPayload);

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
    if (data.cityId != null) {
      const city = await this.requireCity(data.cityId);
      cityId = city.cityId;
      provinceId = city.provinceId;
    }

    const kindPayload =
      data.kindPayload !== undefined || data.kind
        ? parseKindPayload(kind, data.kindPayload ?? existing.kindPayload)
        : undefined;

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
    if (!parent) return { business: null, product: null, inputs: null };

    const [product, inputs] = await Promise.all([
      this.findChild("PRODUCT", parent.id),
      this.findChild("INPUTS", parent.id),
    ]);

    return {
      business: await serializeParent(parent, this.db.instance),
      product: serializeChild(product),
      inputs: serializeChild(inputs),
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
      name: data.name,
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
      status: data.status,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(businessProfiles).set(payload).where(eq(businessProfiles.id, parent.id));
    }

    if (data.videoPublicId) {
      await videoServiceInstance.linkToEntity(this.db.instance, userId, data.videoPublicId, "BUSINESS", parent.id);
    }

    return this.getMine(userId);
  }

  async patchChild(userId: number, kind: BusinessKind, data: PatchBusinessChildSchemaType) {
    const parent = await this.requireParentByOwner(userId);
    if (parent.status === "SUSPENDED") throw new AppError("این کسب‌وکار مسدود است.", 403);
    const child = await this.findChild(kind, parent.id);
    if (!child) throw new AppError("این نوع فعالیت هنوز تأیید نشده است.", 404);

    const table = kind === "PRODUCT" ? productBusinessProfiles : inputsBusinessProfiles;
    const payload: Record<string, unknown> = {};
    if (data.status) payload.status = data.status;
    if (data.name !== undefined) payload.name = data.name.trim();
    if (data.description !== undefined) payload.description = data.description?.trim() || null;
    if (data.kindPayload !== undefined) {
      const parsed = parseKindPayload(kind, data.kindPayload);
      Object.assign(payload, this.childColumnsFromPayload(parsed));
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

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(table).set(payload).where(eq(table.businessId, parent.id));
    }

    return this.getMine(userId);
  }

  async listPublic(kind: BusinessKind, query: PublicSupplierQuerySchemaType) {
    const { page, limit, cityId, provinceId, search, role, verifiedOnly, hasProductsOnly, sort } = query;
    const child = kind === "PRODUCT" ? productBusinessProfiles : inputsBusinessProfiles;
    const listingsTable = kind === "PRODUCT" ? "product_supplier_listings" : "inputs_supplier_listings";
    const needle = search?.trim();
    const roleFilterRaw = role?.trim().toUpperCase();
    // One business can hold multiple roles — match membership, not exact array equality.
    // SORTING also matches legacy PACKHOUSE values still stored in DB.
    const roleCandidates = roleFilterRaw
      ? roleFilterRaw === "SORTING"
        ? (["SORTING", "PACKHOUSE"] as const)
        : ([roleFilterRaw] as const)
      : null;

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

    const roleWhere = roleCandidates
      ? or(
          ...roleCandidates.map(
            (code) =>
              sql`(
                JSON_CONTAINS(COALESCE(${child.roles}, JSON_ARRAY()), CAST(${JSON.stringify(code)} AS JSON))
                OR JSON_SEARCH(COALESCE(${child.roles}, JSON_ARRAY()), 'one', ${code}, NULL, '$[*]') IS NOT NULL
                OR CAST(${child.roles} AS CHAR) LIKE ${`%"${code}"%`}
              )`,
          ),
        )
      : undefined;

    const where = and(
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
      eq(child.status, "ACTIVE"),
      cityId ? eq(businessProfiles.cityId, cityId) : undefined,
      provinceId ? eq(cities.provinceId, provinceId) : undefined,
      verifiedOnly ? gte(businessProfiles.trustLevel, 2) : undefined,
      roleWhere,
      hasProductsOnly ? hasProductsExists : undefined,
      needle
        ? or(like(child.name, `%${needle}%`), like(businessProfiles.name, `%${needle}%`))
        : undefined,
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
        description: sql<string | null>`COALESCE(${child.description}, ${businessProfiles.description})`,
        logoPath: businessProfiles.logoPath,
        coverPath: businessProfiles.coverPath,
        cityId: businessProfiles.cityId,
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
      .leftJoin(cities, eq(businessProfiles.cityId, cities.id));

    const [rows, [{ total }]] = await Promise.all([
      base.where(where).orderBy(...orderBy).limit(limit).offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(businessProfiles)
        .innerJoin(child, eq(child.businessId, businessProfiles.id))
        .leftJoin(cities, eq(businessProfiles.cityId, cities.id))
        .where(where),
    ]);

    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      rows.map((r) => r.cityId).filter((id): id is number => id != null),
    );

    return {
      data: rows.map((row) => {
        const location = row.cityId != null ? labels.get(row.cityId) : undefined;
        return {
          id: row.id,
          name: row.name,
          slug: row.slug,
          description: row.description,
          logoPath: row.logoPath,
          coverPath: row.coverPath,
          cityId: row.cityId,
          publishedAt: row.publishedAt,
          trustLevel: row.trustLevel,
          trustScore: row.trustScore,
          activityCategories: parseStringArray(row.activityCategories),
          yearsOfExperience: row.yearsOfExperience,
          interestTags: parseStringArray(row.interestTags),
          supplierRoles: parseSupplierRoles(row.roles),
          kind,
          cityName: location?.cityName ?? null,
          provinceName: location?.provinceName ?? null,
          locationLabel: location?.label ?? null,
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getPublicBySlug(kind: BusinessKind, slug: string) {
    const [parent] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.slug, slug), eq(businessProfiles.status, "ACTIVE"), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!parent) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const child = await this.findChild(kind, parent.id);
    if (!child || child.status !== "ACTIVE") throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const serialized = await serializeParent(parent, this.db.instance);

    return {
      ...serialized,
      kind,
      name: child.name || parent.name,
      displayName: child.name || parent.name,
      description: child.description ?? parent.description,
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
      product: kind === "PRODUCT" ? serializeChild(child) : null,
      inputs: kind === "INPUTS" ? serializeChild(child) : null,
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
    const child = parent ? await this.findChild(query.kind, parent.id) : null;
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
    const city = await this.requireCity(data.cityId);
    const kindPayload = parseKindPayload(data.kind, data.kindPayload ?? defaultAdminKindPayload(data.kind));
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
      latitude: data.latitude ?? 32.4279,
      longitude: data.longitude ?? 53.688,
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

    await this.db.instance
      .update(businessProfiles)
      .set({ status: data.status })
      .where(eq(businessProfiles.id, businessId));

    await this.writeAudit(adminUserId, "BUSINESS_SUSPEND", "BUSINESS", businessId, {
      status: data.status,
      reason: data.reason ?? null,
    });

    return this.db.instance.select().from(businessProfiles).where(eq(businessProfiles.id, businessId)).limit(1).then((r) => r[0]);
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
        .where(and(eq(businessApplications.id, id), eq(businessApplications.status, "PENDING"), isNull(businessApplications.deletedAt)))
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
            name: application.displayName,
            slug,
            description: application.description,
            logoPath: toStoredPublicPath(application.logoPath),
            coverPath: toStoredPublicPath(application.coverPath),
            galleryPaths: parseStringArray(application.galleryPaths)
              .map((path) => toStoredPublicPath(path))
              .filter((path): path is string => Boolean(path)),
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
        // Second stack (e.g. INPUTS after PRODUCT): merge media from this application onto shared parent.
        const appGallery = parseStringArray(application.galleryPaths)
          .map((path) => toStoredPublicPath(path))
          .filter((path): path is string => Boolean(path));
        const existingGallery = parseStringArray(parent.galleryPaths)
          .map((path) => toStoredPublicPath(path))
          .filter((path): path is string => Boolean(path));
        const mergedGallery = Array.from(new Set([...existingGallery, ...appGallery])).slice(0, 12);
        const parentPatch = patchPayload({
          ...mergeParentContactPatch(parent, application),
          logoPath: parent.logoPath ? undefined : toStoredPublicPath(application.logoPath),
          coverPath: parent.coverPath ? undefined : toStoredPublicPath(application.coverPath),
          galleryPaths: mergedGallery.length > 0 ? mergedGallery : undefined,
        });
        if (Object.keys(parentPatch).length > 0) {
          await tx.update(businessProfiles).set(parentPatch).where(eq(businessProfiles.id, parent.id));
          const [refreshed] = await tx.select().from(businessProfiles).where(eq(businessProfiles.id, parent.id)).limit(1);
          if (refreshed) parent = refreshed;
        }
      }

      const existingChild = await this.findChild(application.kind, parent.id, tx);
      if (existingChild) throw new AppError("این نوع فعالیت قبلاً برای این کسب‌وکار فعال است.", 409);

      await this.insertChild(tx, application.kind, parent.id, kindPayload, {
        name: application.displayName,
        description: application.description,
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

      if (application.videoPublicId) {
        await videoServiceInstance.linkToEntity(tx, application.userId, application.videoPublicId, "BUSINESS", parent.id);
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
    identity: { name: string; description?: string | null },
  ) {
    const columns = this.childColumnsFromPayload(payload);
    const values = {
      businessId,
      status: "ACTIVE" as const,
      name: identity.name.trim(),
      description: identity.description?.trim() || null,
      ...columns,
    };
    if (kind === "PRODUCT") {
      await tx.insert(productBusinessProfiles).values(values);
      return;
    }
    await tx.insert(inputsBusinessProfiles).values(values);
  }

  private childColumnsFromPayload(payload: KindPayload) {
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

  private introColumns(data: CreateBusinessApplicationSchemaType, city: ResolvedCity) {
    return {
      displayName: data.displayName,
      description: data.description ?? null,
      contactPhone: data.contactPhone,
      whatsappPhone: data.whatsappPhone ?? null,
      websiteUrl: data.websiteUrl ?? null,
      instagramUrl: data.instagramUrl ?? null,
      telegramUrl: data.telegramUrl ?? null,
      cityId: city.cityId,
      provinceId: city.provinceId,
      latitude: toDecimalString(data.latitude),
      longitude: toDecimalString(data.longitude),
      address: data.address ?? null,
      logoPath: data.logoPath ?? null,
      coverPath: data.coverPath ?? null,
      galleryPaths: data.galleryPaths ?? [],
      videoPublicId: data.videoPublicId ?? null,
    };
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
      const child = await this.findChild(kind, parent.id);
      if (child) throw new AppError("این نوع فعالیت قبلاً برای کسب‌وکار شما فعال است.", 409);
    }
  }

  private async requireOwnedApplication(userId: number, id: number) {
    const [row] = await this.db.instance
      .select()
      .from(businessApplications)
      .where(and(eq(businessApplications.id, id), eq(businessApplications.userId, userId), isNull(businessApplications.deletedAt)))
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

  async findChild(kind: BusinessKind, businessId: number, tx: DbOrTx = this.db.instance): Promise<ChildRow | null> {
    const table = kind === "PRODUCT" ? productBusinessProfiles : inputsBusinessProfiles;
    const [row] = await tx.select().from(table).where(eq(table.businessId, businessId)).limit(1);
    return row ?? null;
  }

  async requireActiveChild(kind: BusinessKind, businessId: number, tx: DbOrTx = this.db.instance) {
    const [parent] = await tx
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);
    if (!parent || parent.status !== "ACTIVE") throw new AppError("کسب‌وکار فعال نیست.", 400);
    const child = await this.findChild(kind, businessId, tx);
    if (!child || child.status !== "ACTIVE") {
      throw new AppError(kind === "PRODUCT" ? "این کسب‌وکار تامین‌کننده محصول فعال نیست." : "این کسب‌وکار تامین‌کننده نهاده فعال نیست.", 400);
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
      const [existing] = await tx.select({ id: businessProfiles.id }).from(businessProfiles).where(eq(businessProfiles.slug, candidate)).limit(1);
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
