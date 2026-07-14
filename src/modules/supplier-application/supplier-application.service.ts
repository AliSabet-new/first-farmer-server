import { and, desc, eq, isNull } from "drizzle-orm";

import { supplierApplications, users } from "@/config";
import { ErrorDefinitions } from "@/common";
import type { UploadedFileDetails } from "@/common/types/express";
import type { DbOrTx } from "@/common/types/db.types";
import { withDocumentUrls } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";

import type {
  CreateSupplierApplicationSchemaType,
  UpdateSupplierApplicationSchemaType,
} from "@modules/supplier-application/supplier-application.dto";

type DocumentEntry = {
  path: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
};

export class SupplierApplicationService {
  constructor(private readonly db: DBService) {}

  async getMine(userId: number) {
    const [row] = await this.db.instance
      .select()
      .from(supplierApplications)
      .where(eq(supplierApplications.userId, userId))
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

    await this.assertNoPendingApplication(userId);
    await this.assertNotAlreadyApproved(userId);

    const displayName = await this.resolveUserDisplayName(userId);
    const documents = this.mapDocuments(files);

    const [inserted] = await this.db.instance
      .insert(supplierApplications)
      .values({
        userId,
        displayName,
        description: data.description ?? null,
        contactPhone: data.contactPhone,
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

  async updateMine(userId: number, data: UpdateSupplierApplicationSchemaType, files: UploadedFileDetails[]) {
    const current = await this.findOwnedLatest(userId);

    if (current.status !== "REJECTED") {
      throw new AppError("فقط درخواست‌های رد شده قابل ویرایش و ارسال مجدد هستند.", 400);
    }

    const documents = files.length ? this.mapDocuments(files) : (current.documents as DocumentEntry[]);

    if (!documents.length) {
      throw new AppError("حداقل یک فایل مدارک الزامی است.", 400);
    }

    const displayName = await this.resolveUserDisplayName(userId);

    await this.db.instance
      .update(supplierApplications)
      .set({
        displayName,
        description: data.description !== undefined ? data.description : current.description,
        contactPhone: data.contactPhone ?? current.contactPhone,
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

  private async resolveUserDisplayName(userId: number) {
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
    return fullName || user.phone || "تأمین‌کننده";
  }

  private mapDocuments(files: UploadedFileDetails[]): DocumentEntry[] {
    return files.map((file) => ({
      path: file.path,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    }));
  }

  private withPublicDocuments<T extends { documents: unknown }>(row: T) {
    return {
      ...row,
      documents: withDocumentUrls((row.documents as DocumentEntry[]) ?? []),
    };
  }

  private async findById(id: number, tx: DbOrTx = this.db.instance) {
    const [row] = await tx.select().from(supplierApplications).where(eq(supplierApplications.id, id)).limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.withPublicDocuments(row);
  }

  private async findOwnedLatest(userId: number) {
    const [row] = await this.db.instance
      .select()
      .from(supplierApplications)
      .where(eq(supplierApplications.userId, userId))
      .orderBy(desc(supplierApplications.createdAt))
      .limit(1);

    if (!row) throw new AppError("درخواست تامین‌کننده‌ای یافت نشد.", 404);
    return row;
  }

  private async assertNoPendingApplication(userId: number) {
    const [pending] = await this.db.instance
      .select({ id: supplierApplications.id })
      .from(supplierApplications)
      .where(and(eq(supplierApplications.userId, userId), eq(supplierApplications.status, "PENDING")))
      .limit(1);

    if (pending) {
      throw new AppError("یک درخواست در انتظار بررسی دارید.", 409);
    }
  }

  private async assertNotAlreadyApproved(userId: number) {
    const [approved] = await this.db.instance
      .select({ id: supplierApplications.id })
      .from(supplierApplications)
      .where(and(eq(supplierApplications.userId, userId), eq(supplierApplications.status, "APPROVED")))
      .limit(1);

    if (approved) {
      throw new AppError("شما قبلاً به‌عنوان تأمین‌کننده تأیید شده‌اید.", 409);
    }
  }
}

export const supplierApplicationServiceInstance = new SupplierApplicationService(dbServiceInstance);
