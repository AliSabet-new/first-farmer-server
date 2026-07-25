import { and, asc, count, desc, eq, inArray, isNull, like, or } from "drizzle-orm";
import type { AnyColumn } from "drizzle-orm";

import {
  businessProfiles,
  supplierTrustVerifications,
  users,
} from "@/config";
import { createError, createErrorWithMessage, Errors, parseJsonArray } from "@/common";
import type { UploadedFileDetails } from "@/common/types/express";
import { withDocumentUrls, toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { AdminUtils } from "@modules/admin/admin.utils";

import type {
  AdminSupplierTrustListQueryType,
  AdminSupplierTrustReviewBodyType,
} from "@modules/business/supplier-trust.dto";

type DocEntry = {
  path: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
};

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: supplierTrustVerifications.createdAt,
  id: supplierTrustVerifications.id,
  status: supplierTrustVerifications.status,
};

export class SupplierTrustService {
  constructor(private readonly db: DBService) {}

  async getMineForBusiness(userId: number, businessId: number) {
    await this.assertOwnedSupplierBusiness(userId, businessId);

    const [row] = await this.db.instance
      .select()
      .from(supplierTrustVerifications)
      .where(
        and(
          eq(supplierTrustVerifications.businessId, businessId),
          eq(supplierTrustVerifications.userId, userId),
        ),
      )
      .orderBy(desc(supplierTrustVerifications.createdAt))
      .limit(1);

    if (!row) return null;
    return this.serialize(row);
  }

  async createForBusiness(
    userId: number,
    businessId: number,
    nationalId: string,
    photoFile?: UploadedFileDetails | null,
  ) {
    const business = await this.assertOwnedSupplierBusiness(userId, businessId);

    if (business.status !== "ACTIVE") {
      throw new AppError("فقط کسب‌وکار فعال می‌تواند درخواست ارتقا اعتماد بدهد.", 400);
    }
    if ((business.trustLevel ?? 1) >= 2) {
      throw new AppError("این کسب‌وکار قبلاً به سطح ۲ رسیده است.", 409);
    }

    const [blocking] = await this.db.instance
      .select({ id: supplierTrustVerifications.id })
      .from(supplierTrustVerifications)
      .where(
        and(
          eq(supplierTrustVerifications.businessId, businessId),
          inArray(supplierTrustVerifications.status, ["PENDING", "APPROVED"]),
        ),
      )
      .limit(1);

    if (blocking) {
      throw new AppError("یک درخواست احراز هویت در جریان یا تأیید شده دارید.", 409);
    }

    if (!photoFile) {
      throw new AppError("عکس کارت ملی یا چهره الزامی است.", 400);
    }

    const documents = [
      {
        path: photoFile.path,
        originalName: photoFile.originalname,
        mimeType: photoFile.mimetype,
        size: photoFile.size,
      },
    ];

    const [inserted] = await this.db.instance
      .insert(supplierTrustVerifications)
      .values({
        businessId,
        userId,
        status: "PENDING",
        targetLevel: 2,
        nationalId,
        documents,
        videoPath: null,
      })
      .$returningId();

    return this.findById(inserted.id);
  }

  async adminFind(query: AdminSupplierTrustListQueryType) {
    const { page, limit, sort, order, status, search } = query;
    const where = and(
      status ? eq(supplierTrustVerifications.status, status) : undefined,
      search
        ? or(
            like(businessProfiles.name, `%${search}%`),
            like(users.phone, `%${search}%`),
            like(users.firstName, `%${search}%`),
            like(users.lastName, `%${search}%`),
          )
        : undefined,
    );
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: supplierTrustVerifications.id,
          businessId: supplierTrustVerifications.businessId,
          userId: supplierTrustVerifications.userId,
          status: supplierTrustVerifications.status,
          targetLevel: supplierTrustVerifications.targetLevel,
          nationalId: supplierTrustVerifications.nationalId,
          rejectReason: supplierTrustVerifications.rejectReason,
          reviewedAt: supplierTrustVerifications.reviewedAt,
          createdAt: supplierTrustVerifications.createdAt,
          businessName: businessProfiles.name,
          trustLevel: businessProfiles.trustLevel,
          userPhone: users.phone,
          userFirstName: users.firstName,
          userLastName: users.lastName,
        })
        .from(supplierTrustVerifications)
        .innerJoin(businessProfiles, eq(supplierTrustVerifications.businessId, businessProfiles.id))
        .leftJoin(users, eq(supplierTrustVerifications.userId, users.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(supplierTrustVerifications)
        .innerJoin(businessProfiles, eq(supplierTrustVerifications.businessId, businessProfiles.id))
        .leftJoin(users, eq(supplierTrustVerifications.userId, users.id))
        .where(where),
    ]);

    return {
      data: data.map((row) => ({
        ...row,
        userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
      })),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async adminFindOne(id: number) {
    return this.findById(id, true);
  }

  async adminReview(id: number, reviewerId: number, data: AdminSupplierTrustReviewBodyType) {
    const current = await this.findById(id, true);

    if (current.status !== "PENDING") {
      throw createErrorWithMessage(Errors.BadRequest, "فقط درخواست‌های در انتظار بررسی قابل تغییر هستند.");
    }

    if (data.status === "APPROVED") {
      await this.db.instance.transaction(async (tx) => {
        await tx
          .update(supplierTrustVerifications)
          .set({
            status: "APPROVED",
            rejectReason: null,
            reviewedBy: reviewerId,
            reviewedAt: new Date(),
          })
          .where(eq(supplierTrustVerifications.id, id));

        await tx
          .update(businessProfiles)
          .set({ trustLevel: current.targetLevel || 2 })
          .where(eq(businessProfiles.id, current.businessId));
      });

      void notificationServiceInstance.createForUser(current.userId, {
        type: "BUSINESS_APPROVAL",
        title: "احراز هویت تأیید شد",
        message: `پروفایل تأمین‌کننده «${current.businessName ?? ""}» به سطح ${current.targetLevel} ارتقا یافت.`,
        actionUrl: `/profile/business/${current.businessId}`,
      });

      return this.findById(id, true);
    }

    await this.db.instance
      .update(supplierTrustVerifications)
      .set({
        status: data.status,
        rejectReason: data.rejectReason!.trim(),
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
      })
      .where(eq(supplierTrustVerifications.id, id));

    void notificationServiceInstance.createForUser(current.userId, {
      type: "BUSINESS_APPROVAL",
      title:
        data.status === "CHANGES_REQUESTED"
          ? "احراز هویت نیاز به اصلاح دارد"
          : "درخواست احراز هویت رد شد",
      message: data.rejectReason!.trim(),
      actionUrl: `/profile/business/${current.businessId}`,
    });

    return this.findById(id, true);
  }

  private async assertOwnedSupplierBusiness(userId: number, businessId: number) {
    const [business] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.ownerUserId, userId),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!business) throw new AppError("پروفایل کسب‌وکار یافت نشد.", 404);
    if (business.kind !== "SUPPLIER") {
      throw new AppError("احراز هویت سطح ۲ فقط برای تأمین‌کننده محصول است.", 400);
    }
    return business;
  }

  private async findById(id: number, withBusinessName = false) {
    const [row] = await this.db.instance
      .select({
        verification: supplierTrustVerifications,
        businessName: businessProfiles.name,
        trustLevel: businessProfiles.trustLevel,
        userPhone: users.phone,
        userFirstName: users.firstName,
        userLastName: users.lastName,
      })
      .from(supplierTrustVerifications)
      .innerJoin(businessProfiles, eq(supplierTrustVerifications.businessId, businessProfiles.id))
      .leftJoin(users, eq(supplierTrustVerifications.userId, users.id))
      .where(eq(supplierTrustVerifications.id, id))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    return {
      ...this.serialize(row.verification),
      businessName: row.businessName,
      currentTrustLevel: row.trustLevel,
      userPhone: row.userPhone,
      userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
      ...(withBusinessName ? {} : {}),
    };
  }

  private serialize(row: typeof supplierTrustVerifications.$inferSelect) {
    const documents = withDocumentUrls(parseJsonArray<DocEntry>(row.documents));
    return {
      ...row,
      documents,
      videoUrl: row.videoPath ? toPublicStoragePath(row.videoPath) : null,
    };
  }
}

export const supplierTrustServiceInstance = new SupplierTrustService(dbServiceInstance);
