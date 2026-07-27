import { and, asc, count, desc, eq, inArray, isNull, like, or } from "drizzle-orm";
import type { AnyColumn } from "drizzle-orm";

import {
  businessProfiles,
  businessSupplierProfiles,
  supplierTrustVerifications,
  users,
} from "@/config";
import { createError, createErrorWithMessage, Errors, parseJsonArray, parseStringArray } from "@/common";
import type { UploadedFileDetails } from "@/common/types/express";
import { withDocumentUrls, toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { AdminUtils } from "@modules/admin/admin.utils";
import { buildBusinessMedia } from "@modules/business/business-media.utils";

import {
  TRUST_LEVEL,
  TRUST_LEVEL_LABELS,
  toDocEntries,
  type DocEntry,
  type TrustLevel,
} from "@modules/business/supplier-trust.constants";
import type {
  AdminSetBusinessTrustLevelBodyType,
  AdminSupplierTrustListQueryType,
  AdminSupplierTrustReviewBodyType,
  CreateFeaturedTrustRequestSchemaType,
  CreateSpecialtyTrustVerificationSchemaType,
} from "@modules/business/supplier-trust.dto";
import {
  buildSpecialtyFormBlueprint,
  buildSpecialtyPrefill,
  parseAndValidateSpecialtyProfile,
} from "@modules/business/supplier-specialty-form";
import { parseSupplierRoles } from "@modules/supplier-application/supplier-application.utils";
import { videoServiceInstance } from "@modules/video/video.service";

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: supplierTrustVerifications.createdAt,
  id: supplierTrustVerifications.id,
  status: supplierTrustVerifications.status,
};

type VerificationKind = "SPECIALTY" | "IDENTITY" | "FEATURED";

export class SupplierTrustService {
  constructor(private readonly db: DBService) {}

  async getMineSummary(userId: number, businessId: number) {
    const business = await this.assertOwnedSupplierBusiness(userId, businessId);
    const rows = await this.db.instance
      .select()
      .from(supplierTrustVerifications)
      .where(
        and(
          eq(supplierTrustVerifications.businessId, businessId),
          eq(supplierTrustVerifications.userId, userId),
        ),
      )
      .orderBy(desc(supplierTrustVerifications.createdAt));

    const latestByKind = (kind: VerificationKind) => {
      const row = rows.find((item) => item.kind === kind);
      return row ? this.serialize(row) : null;
    };

    const [supplierExt] = await this.db.instance
      .select()
      .from(businessSupplierProfiles)
      .where(eq(businessSupplierProfiles.businessId, businessId))
      .limit(1);

    const level = (business.trustLevel ?? TRUST_LEVEL.BASE) as TrustLevel;
    const supplierRoles = parseSupplierRoles(supplierExt?.supplierRoles);
    const video = await videoServiceInstance.getForEntity("BUSINESS", businessId);
    const prefill = buildSpecialtyPrefill({
      description: business.description,
      interestTags: supplierExt?.interestTags,
      yearsOfExperience: supplierExt?.yearsOfExperience ?? business.yearsOfExperience,
      capacityNotes: supplierExt?.capacityNotes ?? business.capacityNotes,
      coverageNotes: supplierExt?.coverageNotes ?? business.coverageNotes,
      specialtyProfile: supplierExt?.specialtyProfile,
      supplierRoles,
    });

    return {
      trustLevel: level,
      trustLabel: TRUST_LEVEL_LABELS[level] ?? TRUST_LEVEL_LABELS[1],
      specialtyReviewStatus: supplierExt?.specialtyReviewStatus ?? "NONE",
      specialtyRejectReason: supplierExt?.specialtyRejectReason ?? null,
      specialtyCompletedAt: supplierExt?.specialtyCompletedAt ?? null,
      supplierRoles,
      specialtyForm: buildSpecialtyFormBlueprint(supplierRoles),
      prefill,
      media: buildBusinessMedia({
        logoPath: business.logoPath,
        coverPath: business.coverPath,
        galleryPaths: business.galleryPaths,
        video,
      }),
      specialty: latestByKind("SPECIALTY"),
      identity: latestByKind("IDENTITY"),
      featured: latestByKind("FEATURED"),
      nextStep: this.resolveNextStep(level, {
        specialty: latestByKind("SPECIALTY"),
        identity: latestByKind("IDENTITY"),
        featured: latestByKind("FEATURED"),
      }),
    };
  }

  /** @deprecated prefer getMineSummary — returns latest identity/specialty for compat */
  async getMineForBusiness(userId: number, businessId: number) {
    const summary = await this.getMineSummary(userId, businessId);
    return summary.identity ?? summary.specialty ?? null;
  }

  async createSpecialty(
    userId: number,
    businessId: number,
    body: CreateSpecialtyTrustVerificationSchemaType,
    media: {
      documents?: UploadedFileDetails[];
      gallery?: UploadedFileDetails[];
      logo?: UploadedFileDetails | null;
      cover?: UploadedFileDetails | null;
    } = {},
  ) {
    const business = await this.assertOwnedSupplierBusiness(userId, businessId);
    if (business.status !== "ACTIVE") {
      throw new AppError("فقط کسب‌وکار فعال می‌تواند اطلاعات تخصصی ارسال کند.", 400);
    }
    const level = business.trustLevel ?? TRUST_LEVEL.BASE;
    if (level >= TRUST_LEVEL.VERIFIED) {
      throw new AppError("این کسب‌وکار قبلاً نشان تأیید سبز را دریافت کرده است.", 409);
    }

    await this.assertNoBlockingRequest(businessId, "SPECIALTY");

    const [supplierExt] = await this.db.instance
      .select()
      .from(businessSupplierProfiles)
      .where(eq(businessSupplierProfiles.businessId, businessId))
      .limit(1);

    const supplierRoles = parseSupplierRoles(supplierExt?.supplierRoles);
    let specialtyProfile;
    try {
      specialtyProfile = parseAndValidateSpecialtyProfile(body.specialtyProfile ?? {}, supplierRoles);
    } catch (err) {
      throw new AppError(err instanceof Error ? err.message : "اطلاعات تخصصی نامعتبر است", 400);
    }

    const documents = toDocEntries(media.documents ?? [], body.documentKinds);
    const payload = {
      specialtyProfile,
      offeredServices: body.offeredServices ?? [],
      social: body.social ?? {},
      identity: {
        nationalId: body.nationalId,
        fatherName: body.fatherName,
        referralCode: body.referralCode ?? null,
      },
    };

    const currentGallery = parseStringArray(business.galleryPaths);
    const keptSet = new Set((body.keptGalleryPaths ?? []).map((p) => p.trim()).filter(Boolean));
    const retainedGallery =
      body.keptGalleryPaths != null
        ? currentGallery.filter((path) => {
            const publicPath = toPublicStoragePath(path) ?? path;
            return keptSet.has(path) || keptSet.has(publicPath);
          })
        : currentGallery;
    const galleryFiles = media.gallery ?? [];
    const nextGallery = [...retainedGallery, ...galleryFiles.map((f) => f.path)].slice(0, 12);
    const hasGalleryChange = galleryFiles.length > 0 || body.keptGalleryPaths != null;

    const [inserted] = await this.db.instance.transaction(async (tx) => {
      await tx
        .update(businessSupplierProfiles)
        .set({
          specialtyProfile,
          offeredServices: payload.offeredServices,
          specialtyDocuments: documents,
          specialtyReviewStatus: "PENDING",
          specialtyRejectReason: null,
        })
        .where(eq(businessSupplierProfiles.businessId, businessId));

      const profilePatch: Record<string, unknown> = {};
      if (media.logo?.path) profilePatch.logoPath = media.logo.path;
      if (media.cover?.path) profilePatch.coverPath = media.cover.path;
      if (hasGalleryChange) profilePatch.galleryPaths = nextGallery;
      if (Object.keys(profilePatch).length > 0) {
        await tx.update(businessProfiles).set(profilePatch).where(eq(businessProfiles.id, businessId));
      }

      if (body.videoPublicId) {
        await videoServiceInstance.unlinkFromEntity(tx, "BUSINESS", businessId);
        await videoServiceInstance.linkToEntity(tx, userId, body.videoPublicId, "BUSINESS", businessId);
      }

      return tx
        .insert(supplierTrustVerifications)
        .values({
          businessId,
          userId,
          status: "PENDING",
          kind: "SPECIALTY",
          targetLevel: TRUST_LEVEL.VERIFIED,
          payload,
          documents,
          nationalId: body.nationalId,
          videoPath: null,
        })
        .$returningId();
    });

    return this.findById(inserted.id);
  }

  async createIdentity(
    userId: number,
    businessId: number,
    nationalId: string,
    files: {
      idCard?: UploadedFileDetails | null;
      selfie?: UploadedFileDetails | null;
      /** @deprecated single photo fallback */
      photo?: UploadedFileDetails | null;
      extraDocs?: UploadedFileDetails[];
      extraKinds?: string[];
    },
  ) {
    const business = await this.assertOwnedSupplierBusiness(userId, businessId);
    if (business.status !== "ACTIVE") {
      throw new AppError("فقط کسب‌وکار فعال می‌تواند درخواست احراز هویت بدهد.", 400);
    }
    const level = business.trustLevel ?? TRUST_LEVEL.BASE;
    if (level < TRUST_LEVEL.VERIFIED) {
      throw new AppError("ابتدا باید پروفایل تخصصی تأیید شود (نشان سبز).", 400);
    }
    if (level >= TRUST_LEVEL.ACTIVE) {
      throw new AppError("این کسب‌وکار قبلاً به سطح تأمین‌کننده فعال رسیده است.", 409);
    }

    await this.assertNoBlockingRequest(businessId, "IDENTITY");

    const idCard = files.idCard ?? files.photo ?? null;
    const selfie = files.selfie ?? null;
    if (!idCard) {
      throw new AppError("تصویر کارت ملی الزامی است.", 400);
    }
    if (!selfie && !files.photo) {
      // Legacy clients may send only one photo; require selfie for new flow.
      throw new AppError("تصویر سلفی الزامی است.", 400);
    }

    const coreFiles: UploadedFileDetails[] = [idCard];
    const coreKinds: string[] = ["ID_CARD"];
    if (selfie) {
      coreFiles.push(selfie);
      coreKinds.push("SELFIE");
    }

    const documents = [
      ...toDocEntries(coreFiles, coreKinds),
      ...toDocEntries(files.extraDocs ?? [], files.extraKinds),
    ];

    const [inserted] = await this.db.instance
      .insert(supplierTrustVerifications)
      .values({
        businessId,
        userId,
        status: "PENDING",
        kind: "IDENTITY",
        targetLevel: TRUST_LEVEL.ACTIVE,
        nationalId,
        documents,
        payload: null,
        videoPath: null,
      })
      .$returningId();

    return this.findById(inserted.id);
  }

  /** @deprecated alias */
  async createForBusiness(
    userId: number,
    businessId: number,
    nationalId: string,
    photoFile?: UploadedFileDetails | null,
  ) {
    return this.createIdentity(userId, businessId, nationalId, { photo: photoFile });
  }

  async createFeaturedRequest(
    userId: number,
    businessId: number,
    body: CreateFeaturedTrustRequestSchemaType,
  ) {
    const business = await this.assertOwnedSupplierBusiness(userId, businessId);
    if (business.status !== "ACTIVE") {
      throw new AppError("فقط کسب‌وکار فعال می‌تواند درخواست منتخب بدهد.", 400);
    }
    const level = business.trustLevel ?? TRUST_LEVEL.BASE;
    if (level < TRUST_LEVEL.ACTIVE) {
      throw new AppError("ابتدا باید احراز هویت پیشرفته (نشان آبی) تکمیل شود.", 400);
    }
    if (level >= TRUST_LEVEL.FEATURED) {
      throw new AppError("این کسب‌وکار هم‌اکنون منتخب اول کشاورز است.", 409);
    }

    await this.assertNoBlockingRequest(businessId, "FEATURED");

    const [inserted] = await this.db.instance
      .insert(supplierTrustVerifications)
      .values({
        businessId,
        userId,
        status: "PENDING",
        kind: "FEATURED",
        targetLevel: TRUST_LEVEL.FEATURED,
        payload: { note: body.note ?? null },
        documents: [],
        nationalId: null,
        videoPath: null,
      })
      .$returningId();

    return this.findById(inserted.id);
  }

  async adminFind(query: AdminSupplierTrustListQueryType) {
    const { page, limit, sort, order, status, kind, search } = query;
    const where = and(
      status ? eq(supplierTrustVerifications.status, status) : undefined,
      kind ? eq(supplierTrustVerifications.kind, kind) : undefined,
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
          kind: supplierTrustVerifications.kind,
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
        targetLabel: TRUST_LEVEL_LABELS[(row.targetLevel as TrustLevel) ?? 2] ?? null,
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

        const nextLevel = (current.targetLevel || TRUST_LEVEL.VERIFIED) as number;
        await tx
          .update(businessProfiles)
          .set({ trustLevel: nextLevel })
          .where(eq(businessProfiles.id, current.businessId));

        if (current.kind === "SPECIALTY") {
          const payload = (current.payload ?? {}) as {
            specialtyProfile?: Record<string, unknown>;
            offeredServices?: string[];
          };
          await tx
            .update(businessSupplierProfiles)
            .set({
              specialtyProfile: payload.specialtyProfile ?? (current.payload as Record<string, unknown>),
              ...(Array.isArray(payload.offeredServices)
                ? { offeredServices: payload.offeredServices }
                : {}),
              specialtyDocuments: parseJsonArray<DocEntry>(current.documents),
              specialtyCompletedAt: new Date(),
              specialtyReviewStatus: "APPROVED",
              specialtyRejectReason: null,
            })
            .where(eq(businessSupplierProfiles.businessId, current.businessId));
        }
      });

      const label =
        TRUST_LEVEL_LABELS[(current.targetLevel as TrustLevel) ?? 2] ??
        `سطح ${current.targetLevel}`;

      void notificationServiceInstance.createForUser(current.userId, {
        type: "BUSINESS_APPROVAL",
        title: "ارتقای اعتبار تأیید شد",
        message: `پروفایل تأمین‌کننده «${current.businessName ?? ""}» اکنون «${label}» است.`,
        actionUrl: `/profile/business/${current.businessId}`,
      });

      return this.findById(id, true);
    }

    await this.db.instance.transaction(async (tx) => {
      await tx
        .update(supplierTrustVerifications)
        .set({
          status: data.status,
          rejectReason: data.rejectReason!.trim(),
          reviewedBy: reviewerId,
          reviewedAt: new Date(),
        })
        .where(eq(supplierTrustVerifications.id, id));

      if (current.kind === "SPECIALTY") {
        await tx
          .update(businessSupplierProfiles)
          .set({
            specialtyReviewStatus: data.status === "CHANGES_REQUESTED" ? "CHANGES_REQUESTED" : "REJECTED",
            specialtyRejectReason: data.rejectReason!.trim(),
          })
          .where(eq(businessSupplierProfiles.businessId, current.businessId));
      }
    });

    void notificationServiceInstance.createForUser(current.userId, {
      type: "BUSINESS_APPROVAL",
      title:
        data.status === "CHANGES_REQUESTED"
          ? "درخواست اعتبار نیاز به اصلاح دارد"
          : "درخواست اعتبار رد شد",
      message: data.rejectReason!.trim(),
      actionUrl: `/profile/business/${current.businessId}`,
    });

    return this.findById(id, true);
  }

  async adminSetTrustLevel(
    businessId: number,
    reviewerId: number,
    data: AdminSetBusinessTrustLevelBodyType,
  ) {
    const [business] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);

    if (!business) throw createError(Errors.NotFound);
    if (business.kind !== "SUPPLIER") {
      throw new AppError("فقط برای تأمین‌کننده محصول قابل تنظیم است.", 400);
    }

    await this.db.instance
      .update(businessProfiles)
      .set({ trustLevel: data.trustLevel })
      .where(eq(businessProfiles.id, businessId));

    if (data.trustLevel === TRUST_LEVEL.FEATURED) {
      void notificationServiceInstance.createForUser(business.ownerUserId, {
        type: "BUSINESS_APPROVAL",
        title: "شما منتخب اول کشاورز شدید",
        message:
          data.note?.trim() ||
          `تبریک! پروفایل «${business.name}» نشان طلایی منتخب اول کشاورز را دریافت کرد.`,
        actionUrl: `/profile/business/${businessId}`,
      });
    }

    return {
      id: businessId,
      trustLevel: data.trustLevel,
      trustLabel: TRUST_LEVEL_LABELS[data.trustLevel as TrustLevel],
      reviewedBy: reviewerId,
    };
  }

  private resolveNextStep(
    level: number,
    latest: {
      specialty: { status: string } | null;
      identity: { status: string } | null;
      featured: { status: string } | null;
    },
  ) {
    if (level < TRUST_LEVEL.VERIFIED) {
      if (latest.specialty?.status === "PENDING") {
        return { kind: "SPECIALTY" as const, action: "WAIT" as const, label: "در انتظار بررسی اطلاعات تخصصی" };
      }
      return {
        kind: "SPECIALTY" as const,
        action: "SUBMIT" as const,
        label: "تکمیل اطلاعات کسب‌وکار برای دریافت نشان سبز",
      };
    }
    if (level < TRUST_LEVEL.ACTIVE) {
      if (latest.identity?.status === "PENDING") {
        return { kind: "IDENTITY" as const, action: "WAIT" as const, label: "در انتظار احراز هویت پیشرفته" };
      }
      return {
        kind: "IDENTITY" as const,
        action: "SUBMIT" as const,
        label: "شروع احراز هویت پیشرفته برای نشان آبی",
      };
    }
    if (level < TRUST_LEVEL.FEATURED) {
      if (latest.featured?.status === "PENDING") {
        return { kind: "FEATURED" as const, action: "WAIT" as const, label: "در انتظار ارزیابی منتخب" };
      }
      return {
        kind: "FEATURED" as const,
        action: "SUBMIT" as const,
        label: "درخواست بررسی برای نشان منتخب اول کشاورز",
      };
    }
    return { kind: null, action: "DONE" as const, label: "بالاترین سطح اعتبار فعال است" };
  }

  private async assertNoBlockingRequest(businessId: number, kind: VerificationKind) {
    const [blocking] = await this.db.instance
      .select({ id: supplierTrustVerifications.id })
      .from(supplierTrustVerifications)
      .where(
        and(
          eq(supplierTrustVerifications.businessId, businessId),
          eq(supplierTrustVerifications.kind, kind),
          inArray(supplierTrustVerifications.status, ["PENDING", "APPROVED"]),
        ),
      )
      .limit(1);

    if (blocking) {
      throw new AppError("یک درخواست هم‌نوع در جریان یا تأیید شده دارید.", 409);
    }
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
      throw new AppError("این مسیر فقط برای تأمین‌کننده محصول است.", 400);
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
      targetLabel: TRUST_LEVEL_LABELS[(row.targetLevel as TrustLevel) ?? 2] ?? null,
    };
  }
}

export const supplierTrustServiceInstance = new SupplierTrustService(dbServiceInstance);
