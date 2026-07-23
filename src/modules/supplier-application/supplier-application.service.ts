import { and, desc, eq, inArray } from "drizzle-orm";

import { supplierApplications, users } from "@/config";
import { SUPPLIER_APPLICATION_CATEGORIES } from "@/config/schema/enums";
import { ErrorDefinitions, parseJsonArray, parseStringArray, toDecimalString } from "@/common";
import type { UploadedFileDetails } from "@/common/types/express";
import type { DbOrTx } from "@/common/types/db.types";
import { withDocumentUrls } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";

import {
  capabilitiesForCategory,
  type CreateSupplierApplicationSchemaType,
  type UpdateSupplierApplicationSchemaType,
} from "@modules/supplier-application/supplier-application.dto";

type DocumentEntry = {
  path: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
};

type ApplicationCategory = (typeof SUPPLIER_APPLICATION_CATEGORIES)[number];

export class SupplierApplicationService {
  constructor(private readonly db: DBService) {}

  async getMine(userId: number, category?: ApplicationCategory) {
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

    return row ? this.withPublicDocuments(row) : null;
  }

  async listMine(userId: number) {
    const rows = await this.db.instance
      .select()
      .from(supplierApplications)
      .where(eq(supplierApplications.userId, userId))
      .orderBy(desc(supplierApplications.createdAt));

    return rows.map((row) => this.withPublicDocuments(row));
  }

  async create(userId: number, data: CreateSupplierApplicationSchemaType, files: UploadedFileDetails[]) {
    if (!files.length) {
      throw new AppError("حداقل یک فایل مدارک الزامی است.", 400);
    }

    const category = data.applicationCategory ?? "SUPPLIER";
    await this.assertNoBlockingApplication(userId, category);

    const displayName = await this.resolveUserDisplayName(userId, category);
    const documents = this.mapDocuments(files);
    const equipmentCapabilities = capabilitiesForCategory(category);

    const [inserted] = await this.db.instance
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
        capacityNotes: data.capacityNotes ?? null,
        coverageNotes: data.coverageNotes ?? null,
        interestTags: data.interestTags,
        documents,
        status: "PENDING",
      })
      .$returningId();

    return this.findById(inserted.id);
  }

  async updateMine(
    userId: number,
    applicationId: number,
    data: UpdateSupplierApplicationSchemaType,
    files: UploadedFileDetails[],
  ) {
    const current = await this.findOwnedById(userId, applicationId);

    if (current.status !== "REJECTED") {
      throw new AppError("فقط درخواست‌های رد شده قابل ویرایش و ارسال مجدد هستند.", 400);
    }

    const category = current.applicationCategory;
    await this.assertNoBlockingApplication(userId, category, current.id);

    const currentDocs = parseJsonArray<DocumentEntry>(current.documents);
    const keptPaths = new Set(
      (data.keptDocumentPaths ?? []).map((path) => path.trim()).filter(Boolean),
    );
    const keptDocs =
      data.keptDocumentPaths != null
        ? currentDocs.filter((doc) => doc.path && keptPaths.has(doc.path))
        : currentDocs;
    const uploadedDocs = this.mapDocuments(files);
    const documents = [...keptDocs, ...uploadedDocs];

    if (!documents.length) {
      throw new AppError("حداقل یک فایل مدارک الزامی است.", 400);
    }

    const displayName = await this.resolveUserDisplayName(userId, category);
    const equipmentCapabilities = capabilitiesForCategory(category);

    await this.db.instance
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
        capacityNotes: data.capacityNotes !== undefined ? data.capacityNotes : current.capacityNotes,
        coverageNotes: data.coverageNotes !== undefined ? data.coverageNotes : current.coverageNotes,
        interestTags: data.interestTags ?? current.interestTags,
        documents,
        status: "PENDING",
        rejectReason: null,
        reviewedBy: null,
        reviewedAt: null,
      })
      .where(eq(supplierApplications.id, current.id));

    return this.findById(current.id);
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

  private withPublicDocuments<T extends {
    documents: unknown;
    offeredServices?: unknown;
    interestTags?: unknown;
    equipmentCapabilities?: unknown;
  }>(row: T) {
    return {
      ...row,
      documents: withDocumentUrls(parseJsonArray<DocumentEntry>(row.documents)),
      offeredServices: parseStringArray(row.offeredServices),
      interestTags: parseStringArray(row.interestTags),
      equipmentCapabilities: parseJsonArray<"DRONE" | "COMBINE">(row.equipmentCapabilities).filter(
        (item): item is "DRONE" | "COMBINE" => item === "DRONE" || item === "COMBINE",
      ),
    };
  }

  private async findById(id: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx.select().from(supplierApplications).where(eq(supplierApplications.id, id)).limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.withPublicDocuments(row);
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
