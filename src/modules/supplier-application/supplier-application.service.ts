import { and, desc, eq, inArray } from "drizzle-orm";

import { provinces, supplierApplications, users } from "@/config";
import { SUPPLIER_APPLICATION_CATEGORIES } from "@/config/schema/enums";
import { ErrorDefinitions, parseJsonArray, parseStringArray, toDecimalString } from "@/common";
import type { UploadedFileDetails } from "@/common/types/express";
import type { DbOrTx } from "@/common/types/db.types";
import { toPublicStoragePath, withDocumentUrls } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { videoServiceInstance } from "@modules/video/video.service";

import {
  capabilitiesForCategory,
  type CreateSupplierApplicationSchemaType,
  type UpdateSupplierApplicationSchemaType,
} from "@modules/supplier-application/supplier-application.dto";
import {
  formatSupplierCapacityNotes,
  formatSupplierCoverageNotes,
  parseActivityScopes,
  parseIdArray,
  parseSupplierRoles,
} from "@modules/supplier-application/supplier-application.utils";

type DocumentEntry = {
  path: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
};

type ApplicationCategory = (typeof SUPPLIER_APPLICATION_CATEGORIES)[number];

type MediaFiles = {
  documents: UploadedFileDetails[];
  gallery: UploadedFileDetails[];
  logo?: UploadedFileDetails | null;
  cover?: UploadedFileDetails | null;
};

const MAX_GALLERY = 12;

export class SupplierApplicationService {
  constructor(private readonly db: DBService) {}

  async getMine(userId: number, category?: ApplicationCategory, applicationId?: number) {
    if (applicationId != null && applicationId > 0) {
      const [row] = await this.db.instance
        .select()
        .from(supplierApplications)
        .where(
          and(
            eq(supplierApplications.userId, userId),
            eq(supplierApplications.id, applicationId),
            category ? eq(supplierApplications.applicationCategory, category) : undefined,
          ),
        )
        .limit(1);
      return row ? this.serialize(row) : null;
    }

    const [row] = await this.db.instance
      .select()
      .from(supplierApplications)
      .where(
        and(
          eq(supplierApplications.userId, userId),
          category ? eq(supplierApplications.applicationCategory, category) : undefined,
        ),
      )
      .orderBy(desc(supplierApplications.createdAt))
      .limit(1);

    return row ? this.serialize(row) : null;
  }

  async listMine(userId: number) {
    const rows = await this.db.instance
      .select()
      .from(supplierApplications)
      .where(eq(supplierApplications.userId, userId))
      .orderBy(desc(supplierApplications.createdAt));

    return Promise.all(rows.map((row) => this.serialize(row)));
  }

  async create(userId: number, data: CreateSupplierApplicationSchemaType, media: MediaFiles) {
    const category = data.applicationCategory ?? "SUPPLIER";
    await this.assertNoBlockingApplication(userId, category);

    const displayName =
      data.displayName?.trim() || (await this.resolveUserDisplayName(userId, category));
    const documents = this.mapDocuments(media.documents);
    const galleryPaths = media.gallery.map((file) => file.path).slice(0, MAX_GALLERY);
    const logoPath = media.logo?.path ?? null;
    const coverPath = media.cover?.path ?? null;
    const equipmentCapabilities = capabilitiesForCategory(category);
    const derived = await this.deriveCoverageAndCapacity(data);

    const inserted = await this.db.instance.transaction(async (tx) => {
      const [row] = await tx
        .insert(supplierApplications)
        .values({
          userId,
          applicationCategory: category,
          displayName,
          description: data.description ?? null,
          contactPhone: data.contactPhone,
          contactEmail: data.contactEmail ?? null,
          websiteUrl: data.websiteUrl ?? null,
          instagramUrl: data.instagramUrl ?? null,
          telegramUrl: data.telegramUrl ?? null,
          whatsappPhone: data.whatsappPhone ?? null,
          addressLine: data.addressLine ?? null,
          latitude: toDecimalString(data.latitude) ?? null,
          longitude: toDecimalString(data.longitude) ?? null,
          serviceRadiusKm: toDecimalString(data.serviceRadiusKm) ?? null,
          operatingHours: data.operatingHours ?? null,
          offeredServices: data.offeredServices ?? [],
          yearsOfExperience: data.yearsOfExperience ?? null,
          licensesNotes: data.licensesNotes ?? null,
          insuranceNotes: data.insuranceNotes ?? null,
          equipmentCapabilities,
          provinceId: data.provinceId,
          cityId: data.cityId,
          capacityNotes: derived.capacityNotes,
          capacityAmount: toDecimalString(data.capacityAmount) ?? null,
          capacityUnit: data.capacityUnit ?? null,
          capacityPeriod: data.capacityPeriod ?? null,
          coverageNotes: derived.coverageNotes,
          coverageProvinceIds: data.coverageProvinceIds ?? [],
          coverageNationwide: data.coverageNationwide ?? false,
          coverageExport: data.coverageExport ?? false,
          interestTags: data.interestTags ?? [],
          supplierRoles: data.supplierRoles ?? [],
          activityScopes: data.activityScopes ?? [],
          documents,
          logoPath,
          coverPath,
          galleryPaths,
          termsAcceptedAt: data.termsAccepted ? new Date() : null,
          status: "PENDING",
        })
        .$returningId();

      await videoServiceInstance.linkToEntity(
        tx,
        userId,
        data.videoPublicId,
        "SUPPLIER_APPLICATION",
        row.id,
      );

      return row.id;
    });

    return this.findById(inserted);
  }

  async updateMine(
    userId: number,
    applicationId: number,
    data: UpdateSupplierApplicationSchemaType,
    media: MediaFiles,
  ) {
    const current = await this.findOwnedById(userId, applicationId);

    if (current.status !== "REJECTED" && current.status !== "CHANGES_REQUESTED") {
      throw new AppError("فقط درخواست‌های ردشده یا نیازمند اصلاح قابل ویرایش هستند.", 400);
    }

    const category = current.applicationCategory;
    await this.assertNoBlockingApplication(userId, category, current.id);

    const currentDocs = parseJsonArray<DocumentEntry>(current.documents);
    const keptPaths = new Set(
      (data.keptDocumentPaths ?? []).map((path) => path.trim()).filter(Boolean),
    );
    const keptDocs =
      data.keptDocumentPaths != null
        ? currentDocs.filter((doc) => {
            if (!doc.path) return false;
            const publicPath = toPublicStoragePath(doc.path) ?? doc.path;
            return keptPaths.has(doc.path) || keptPaths.has(publicPath);
          })
        : currentDocs;
    const documents = [...keptDocs, ...this.mapDocuments(media.documents)];

    const currentGallery = parseStringArray(current.galleryPaths);
    const keptGallery = new Set(
      (data.keptGalleryPaths ?? []).map((path) => path.trim()).filter(Boolean),
    );
    const retainedGallery =
      data.keptGalleryPaths != null
        ? currentGallery.filter((path) => {
            const publicPath = toPublicStoragePath(path) ?? path;
            return keptGallery.has(path) || keptGallery.has(publicPath);
          })
        : currentGallery;
    const galleryPaths = [
      ...retainedGallery,
      ...media.gallery.map((file) => file.path),
    ].slice(0, MAX_GALLERY);

    const displayName =
      data.displayName?.trim() ||
      current.displayName ||
      (await this.resolveUserDisplayName(userId, category));
    const equipmentCapabilities = capabilitiesForCategory(category);
    const mergedForDerive = {
      capacityAmount: data.capacityAmount ?? (current.capacityAmount != null ? Number(current.capacityAmount) : undefined),
      capacityUnit: data.capacityUnit ?? current.capacityUnit ?? undefined,
      capacityPeriod: data.capacityPeriod ?? current.capacityPeriod ?? undefined,
      capacityNotes: data.capacityNotes !== undefined ? data.capacityNotes : current.capacityNotes,
      coverageProvinceIds:
        data.coverageProvinceIds ?? parseIdArray(current.coverageProvinceIds),
      coverageNationwide:
        data.coverageNationwide !== undefined
          ? data.coverageNationwide
          : Boolean(current.coverageNationwide),
      coverageExport:
        data.coverageExport !== undefined ? data.coverageExport : Boolean(current.coverageExport),
      coverageNotes: data.coverageNotes !== undefined ? data.coverageNotes : current.coverageNotes,
    };
    const derived = await this.deriveCoverageAndCapacity(mergedForDerive);

    await this.db.instance.transaction(async (tx) => {
      await tx
        .update(supplierApplications)
        .set({
          displayName,
          applicationCategory: category,
          description: data.description !== undefined ? data.description : current.description,
          contactPhone: data.contactPhone ?? current.contactPhone,
          contactEmail: data.contactEmail !== undefined ? data.contactEmail : current.contactEmail,
          websiteUrl: data.websiteUrl !== undefined ? data.websiteUrl : current.websiteUrl,
          instagramUrl: data.instagramUrl !== undefined ? data.instagramUrl : current.instagramUrl,
          telegramUrl: data.telegramUrl !== undefined ? data.telegramUrl : current.telegramUrl,
          whatsappPhone: data.whatsappPhone !== undefined ? data.whatsappPhone : current.whatsappPhone,
          addressLine: data.addressLine !== undefined ? data.addressLine : current.addressLine,
          latitude:
            data.latitude !== undefined ? (toDecimalString(data.latitude) ?? null) : current.latitude,
          longitude:
            data.longitude !== undefined ? (toDecimalString(data.longitude) ?? null) : current.longitude,
          serviceRadiusKm:
            data.serviceRadiusKm !== undefined
              ? (toDecimalString(data.serviceRadiusKm) ?? null)
              : current.serviceRadiusKm,
          operatingHours: data.operatingHours !== undefined ? data.operatingHours : current.operatingHours,
          offeredServices: data.offeredServices ?? current.offeredServices,
          yearsOfExperience:
            data.yearsOfExperience !== undefined ? data.yearsOfExperience : current.yearsOfExperience,
          licensesNotes: data.licensesNotes !== undefined ? data.licensesNotes : current.licensesNotes,
          insuranceNotes: data.insuranceNotes !== undefined ? data.insuranceNotes : current.insuranceNotes,
          equipmentCapabilities,
          provinceId: data.provinceId ?? current.provinceId,
          cityId: data.cityId ?? current.cityId,
          capacityNotes: derived.capacityNotes,
          capacityAmount:
            data.capacityAmount !== undefined
              ? (toDecimalString(data.capacityAmount) ?? null)
              : current.capacityAmount,
          capacityUnit: data.capacityUnit !== undefined ? data.capacityUnit : current.capacityUnit,
          capacityPeriod: data.capacityPeriod !== undefined ? data.capacityPeriod : current.capacityPeriod,
          coverageNotes: derived.coverageNotes,
          coverageProvinceIds: data.coverageProvinceIds ?? current.coverageProvinceIds,
          coverageNationwide:
            data.coverageNationwide !== undefined ? data.coverageNationwide : current.coverageNationwide,
          coverageExport: data.coverageExport !== undefined ? data.coverageExport : current.coverageExport,
          interestTags: data.interestTags ?? current.interestTags,
          supplierRoles: data.supplierRoles ?? current.supplierRoles,
          activityScopes: data.activityScopes ?? current.activityScopes,
          documents,
          logoPath: media.logo?.path ?? current.logoPath,
          coverPath: media.cover?.path ?? current.coverPath,
          galleryPaths,
          termsAcceptedAt: data.termsAccepted ? new Date() : current.termsAcceptedAt,
          status: "PENDING",
          rejectReason: null,
          reviewedBy: null,
          reviewedAt: null,
        })
        .where(eq(supplierApplications.id, current.id));

      if (data.videoPublicId !== undefined) {
        await videoServiceInstance.unlinkFromEntity(tx, "SUPPLIER_APPLICATION", current.id);
        await videoServiceInstance.linkToEntity(
          tx,
          userId,
          data.videoPublicId,
          "SUPPLIER_APPLICATION",
          current.id,
        );
      }
    });

    return this.findById(current.id);
  }

  private async deriveCoverageAndCapacity(data: {
    capacityAmount?: number | null;
    capacityUnit?: "KG" | "TON" | null;
    capacityPeriod?: "DAY" | "WEEK" | "MONTH" | "YEAR" | null;
    capacityNotes?: string | null;
    coverageProvinceIds?: number[];
    coverageNationwide?: boolean;
    coverageExport?: boolean;
    coverageNotes?: string | null;
  }) {
    const structuredCapacity = formatSupplierCapacityNotes({
      amount: data.capacityAmount,
      unit: data.capacityUnit,
      period: data.capacityPeriod,
    });

    const provinceIds = data.coverageProvinceIds ?? [];
    let provinceNames: string[] = [];
    if (provinceIds.length > 0) {
      const rows = await this.db.instance
        .select({ id: provinces.id, name: provinces.name })
        .from(provinces);
      const byId = new Map(rows.map((row) => [row.id, row.name]));
      provinceNames = provinceIds.map((id) => byId.get(id)).filter((name): name is string => Boolean(name));
    }

    const structuredCoverage = formatSupplierCoverageNotes({
      provinceNames,
      nationwide: data.coverageNationwide,
      exportCapable: data.coverageExport,
    });

    return {
      capacityNotes: structuredCapacity ?? data.capacityNotes ?? null,
      coverageNotes: structuredCoverage ?? data.coverageNotes ?? null,
    };
  }

  private async resolveUserDisplayName(userId: number, category: ApplicationCategory) {
    const [user] = await this.db.instance
      .select({
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const fullName = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
    const base = fullName || user.phone || "تأمین‌کننده";
    if (category === "DRONE") return `${base} · پهپاد`;
    if (category === "COMBINE") return `${base} · کمباین`;
    return base;
  }

  private mapDocuments(files: UploadedFileDetails[]): DocumentEntry[] {
    return files.map((file) => ({
      path: file.path,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    }));
  }

  private async serialize<T extends {
    id: number | string;
    userId?: number | string;
    provinceId?: number | string | null;
    cityId?: number | string | null;
    yearsOfExperience?: number | string | null;
    documents: unknown;
    offeredServices?: unknown;
    interestTags?: unknown;
    equipmentCapabilities?: unknown;
    supplierRoles?: unknown;
    activityScopes?: unknown;
    coverageProvinceIds?: unknown;
    coverageNationwide?: unknown;
    coverageExport?: unknown;
    capacityAmount?: unknown;
    galleryPaths?: unknown;
    logoPath?: string | null;
    coverPath?: string | null;
  }>(row: T) {
    const id = Number(row.id);
    const video = await videoServiceInstance.getForEntity("SUPPLIER_APPLICATION", id);
    const galleryPaths = parseStringArray(row.galleryPaths);

    return {
      ...row,
      id,
      userId: row.userId != null ? Number(row.userId) : row.userId,
      provinceId: row.provinceId != null ? Number(row.provinceId) : null,
      cityId: row.cityId != null ? Number(row.cityId) : null,
      yearsOfExperience:
        row.yearsOfExperience != null && String(row.yearsOfExperience).trim() !== ""
          ? Number(row.yearsOfExperience)
          : null,
      documents: withDocumentUrls(parseJsonArray<DocumentEntry>(row.documents)),
      offeredServices: parseStringArray(row.offeredServices),
      interestTags: parseStringArray(row.interestTags),
      supplierRoles: parseSupplierRoles(row.supplierRoles),
      activityScopes: parseActivityScopes(row.activityScopes),
      coverageProvinceIds: parseIdArray(row.coverageProvinceIds),
      coverageNationwide: Boolean(row.coverageNationwide),
      coverageExport: Boolean(row.coverageExport),
      capacityAmount: row.capacityAmount != null ? Number(row.capacityAmount) : null,
      equipmentCapabilities: parseJsonArray<"DRONE" | "COMBINE">(row.equipmentCapabilities).filter(
        (item): item is "DRONE" | "COMBINE" => item === "DRONE" || item === "COMBINE",
      ),
      logoPath: toPublicStoragePath(row.logoPath) ?? row.logoPath ?? null,
      coverPath: toPublicStoragePath(row.coverPath) ?? row.coverPath ?? null,
      galleryPaths: galleryPaths.map((path) => toPublicStoragePath(path) ?? path),
      video,
      videoPublicId: video?.publicId ?? null,
    };
  }

  private async findById(id: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx.select().from(supplierApplications).where(eq(supplierApplications.id, id)).limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.serialize(row);
  }

  private async findOwnedById(userId: number, applicationId: number) {
    const [row] = await this.db.instance
      .select()
      .from(supplierApplications)
      .where(and(eq(supplierApplications.id, applicationId), eq(supplierApplications.userId, userId)))
      .limit(1);

    if (!row) throw new AppError("درخواست تامین‌کننده‌ای یافت نشد.", 404);
    return row;
  }

  private async assertNoBlockingApplication(
    userId: number,
    category: ApplicationCategory,
    excludeId?: number,
  ) {
    const rows = await this.db.instance
      .select({
        id: supplierApplications.id,
        status: supplierApplications.status,
      })
      .from(supplierApplications)
      .where(
        and(
          eq(supplierApplications.userId, userId),
          eq(supplierApplications.applicationCategory, category),
          inArray(supplierApplications.status, ["PENDING", "APPROVED"]),
        ),
      );

    const blocking = rows.find((row) => row.id !== excludeId);
    if (!blocking) return;

    if (blocking.status === "PENDING") {
      throw new AppError("برای این نوع خدمت یک درخواست در انتظار بررسی دارید.", 409);
    }

    throw new AppError("شما قبلاً برای این نوع خدمت تأیید شده‌اید.", 409);
  }
}

export const supplierApplicationServiceInstance = new SupplierApplicationService(dbServiceInstance);
