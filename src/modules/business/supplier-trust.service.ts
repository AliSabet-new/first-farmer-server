import { and, asc, count, desc, eq, inArray, isNull, like, or } from "drizzle-orm";
import type { AnyColumn } from "drizzle-orm";

import {
  businessProfiles,
  equipmentBusinessProfiles,
  inputsBusinessProfiles,
  productBusinessProfiles,
  serviceProfiles,
  supplierTrustVerifications,
  users,
} from "@/config";
import { createError, createErrorWithMessage, Errors, parseJsonArray } from "@/common";
import type { UploadedFileDetails } from "@/common/types/express";
import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { withDocumentUrls, toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { AdminUtils } from "@modules/admin/admin.utils";

import type { BusinessKind } from "@/config/schema/enums";
import { coalesceChildBusinessName } from "@modules/business/business-brand.utils";
import { assertGoodsBusinessKind, isServiceProviderKind } from "@modules/supply/supply-kind.utils";
import {
  SUPPLIER_FEATURED_SELF_SERVE_ENABLED,
  TRUST_LEVEL,
  TRUST_LEVEL_LABELS,
  toDocEntries,
  type DocEntry,
  type TrustLevel,
} from "@modules/business/supplier-trust.constants";
import { assertNationalIdAvailableForUser } from "@modules/business/national-id-uniqueness.utils";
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
  parseSupplierRoles,
} from "@modules/business/supplier-specialty-form";
import { zohalShahkarInquiry } from "@modules/identity/zohal.client";
import { unlockRequestsFromApprovedApplication } from "@modules/business/national-id-uniqueness.utils";

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: supplierTrustVerifications.createdAt,
  id: supplierTrustVerifications.id,
  status: supplierTrustVerifications.status,
};

type VerificationKind = "SPECIALTY" | "FEATURED";

export class SupplierTrustService {
  constructor(private readonly db: DBService) {}

  async getMineSummary(userId: number, businessId: number, kind?: BusinessKind) {
    const business = await this.assertOwnedBusiness(userId, businessId);
    const unlockedTrust = await unlockRequestsFromApprovedApplication(this.db.instance, {
      domain: "GOODS",
      userId,
      profileId: business.id,
      trustLevel: business.trustLevel,
    });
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

    const specialty = latestByKind("SPECIALTY");
    const featured = latestByKind("FEATURED");
    const level = (unlockedTrust ?? business.trustLevel ?? TRUST_LEVEL.BASE) as TrustLevel;

    if (isServiceProviderKind(kind)) {
      throw new AppError(
        "تأیید تخصص خدمات‌دهنده دیگر روی پروفایل کسب‌وکار نیست؛ از مسیر پروفایل خدمات استفاده کنید.",
        400,
      );
    }

    const goodsKind = kind ? assertGoodsBusinessKind(kind) : undefined;
    const child = await this.resolveGoodsChild(businessId, goodsKind);
    const supplierRoles = parseSupplierRoles(child?.roles, goodsKind);
    const existingProfile =
      specialty?.payload && typeof specialty.payload === "object"
        ? (specialty.payload as { specialtyProfile?: unknown }).specialtyProfile
        : null;

    const prefill = buildSpecialtyPrefill({
      description: child?.description ?? null,
      interestTags: child?.interestTags,
      yearsOfExperience: child?.yearsOfExperience ?? null,
      coverageNotes: child?.coverageNotes ?? null,
      specialtyProfile: existingProfile,
      supplierRoles,
    });

    return {
      trustLevel: level,
      trustLabel: TRUST_LEVEL_LABELS[level] ?? TRUST_LEVEL_LABELS[1],
      trustScore: business.trustScore ?? null,
      specialtyReviewStatus: specialty?.status ?? "NONE",
      specialtyRejectReason: specialty?.status === "REJECTED" || specialty?.status === "CHANGES_REQUESTED"
        ? specialty.rejectReason ?? null
        : null,
      specialtyCompletedAt: specialty?.status === "APPROVED" ? specialty.reviewedAt ?? null : null,
      domain: "GOODS_SUPPLIER" as const,
      supplierRoles,
      specialtyForm: buildSpecialtyFormBlueprint(supplierRoles, goodsKind),
      prefill,
      specialty,
      identity: null,
      featured,
      nextStep: this.resolveNextStep(level, { specialty, featured }),
    };
  }

  async getMineForBusiness(userId: number, businessId: number) {
    const summary = await this.getMineSummary(userId, businessId);
    return summary.specialty ?? summary.featured ?? null;
  }

  async createSpecialty(
    userId: number,
    businessId: number,
    body: CreateSpecialtyTrustVerificationSchemaType,
    documents: UploadedFileDetails[] = [],
    kind?: BusinessKind,
  ) {
    const business = await this.assertOwnedBusiness(userId, businessId);
    if (business.status !== "ACTIVE") {
      throw new AppError("فقط کسب‌وکار فعال می‌تواند درخواست ارتقا اعتماد بدهد.", 400);
    }
    const level = business.trustLevel ?? TRUST_LEVEL.BASE;
    if (level >= TRUST_LEVEL.VERIFIED) {
      throw new AppError("این کسب‌وکار قبلاً نشان سبز دریافت کرده است.", 409);
    }

    await this.assertNoBlockingRequest(businessId, "SPECIALTY");
    await assertNationalIdAvailableForUser(this.db.instance, body.nationalId, userId);

    let specialtyProfile: Record<string, unknown>;
    if (isServiceProviderKind(kind)) {
      throw new AppError(
        "تأیید تخصص خدمات‌دهنده دیگر روی پروفایل کسب‌وکار نیست؛ از مسیر پروفایل خدمات استفاده کنید.",
        400,
      );
    } else {
      const goodsKind = kind ? assertGoodsBusinessKind(kind) : undefined;
      const child = await this.resolveGoodsChild(businessId, goodsKind);
      const supplierRoles = parseSupplierRoles(child?.roles, goodsKind);
      try {
        specialtyProfile = parseAndValidateSpecialtyProfile(
          body.specialtyProfile ?? {},
          supplierRoles,
          goodsKind,
        ) as Record<string, unknown>;
      } catch (err) {
        throw new AppError(err instanceof Error ? err.message : "اطلاعات تخصصی نامعتبر است", 400);
      }
    }

    const docEntries = toDocEntries(documents, body.documentKinds);
    const payload = {
      specialtyProfile,
      identity: {
        nationalId: body.nationalId,
        fatherName: body.fatherName,
        referralCode: body.referralCode ?? null,
      },
      note: body.note ?? null,
      stackKind: kind ?? null,
      domain: "GOODS_SUPPLIER",
    };

    const [inserted] = await this.db.instance
      .insert(supplierTrustVerifications)
      .values({
        businessId,
        userId,
        status: "PENDING",
        kind: "SPECIALTY",
        targetLevel: TRUST_LEVEL.VERIFIED,
        payload,
        documents: docEntries,
        nationalId: body.nationalId,
        videoPath: null,
      })
      .$returningId();

    return this.findById(inserted.id);
  }

  async createFeaturedRequest(
    userId: number,
    businessId: number,
    body: CreateFeaturedTrustRequestSchemaType,
  ) {
    if (!SUPPLIER_FEATURED_SELF_SERVE_ENABLED) {
      throw new AppError(
        "نشان طلایی و اولویت نمایش فعلاً فقط توسط ادمین اختصاص داده می‌شود.",
        403,
      );
    }

    const business = await this.assertOwnedBusiness(userId, businessId);
    if (business.status !== "ACTIVE") {
      throw new AppError("فقط کسب‌وکار فعال می‌تواند درخواست منتخب بدهد.", 400);
    }
    const level = business.trustLevel ?? TRUST_LEVEL.BASE;
    if (level < TRUST_LEVEL.VERIFIED) {
      throw new AppError("ابتدا باید نشان سبز (تأیید مدارک) را دریافت کنید.", 400);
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
    if (!query.status) return this.adminFindAllBusinesses(query);

    const { page, limit, sort, order, status, kind, search } = query;
    const where = and(
      status ? eq(supplierTrustVerifications.status, status) : undefined,
      kind ? eq(supplierTrustVerifications.kind, kind) : undefined,
      search
        ? or(
            persianContainsWhere(
              [
                productBusinessProfiles.name,
                inputsBusinessProfiles.name,
                equipmentBusinessProfiles.name,
                users.firstName,
                users.lastName,
              ],
              search,
            ),
            like(users.phone, `%${search}%`),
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
          businessName: coalesceChildBusinessName,
          trustLevel: businessProfiles.trustLevel,
          trustScore: businessProfiles.trustScore,
          userPhone: users.phone,
          userFirstName: users.firstName,
          userLastName: users.lastName,
        })
        .from(supplierTrustVerifications)
        .innerJoin(businessProfiles, eq(supplierTrustVerifications.businessId, businessProfiles.id))
        .leftJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(
          equipmentBusinessProfiles,
          eq(equipmentBusinessProfiles.businessId, businessProfiles.id),
        )

        .leftJoin(users, eq(supplierTrustVerifications.userId, users.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(supplierTrustVerifications)
        .innerJoin(businessProfiles, eq(supplierTrustVerifications.businessId, businessProfiles.id))
        .leftJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(
          equipmentBusinessProfiles,
          eq(equipmentBusinessProfiles.businessId, businessProfiles.id),
        )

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

  /**
   * «همه وضعیت‌ها»: every supplier, including unverified stores and platform-owned
   * ones that never sent a verification request.
   */
  private async adminFindAllBusinesses(query: AdminSupplierTrustListQueryType) {
    const { page, limit, search } = query;
    const needle = search?.trim();
    const where = and(
      isNull(businessProfiles.deletedAt),
      needle
        ? or(
            persianContainsWhere(
              [
                productBusinessProfiles.name,
                inputsBusinessProfiles.name,
                equipmentBusinessProfiles.name,
              ],
              needle,
            ),
            like(users.phone, `%${needle}%`),
            like(businessProfiles.contactPhone, `%${needle}%`),
            like(businessProfiles.supportPhone, `%${needle}%`),
          )
        : undefined,
    );

    const businessSelect = {
      businessId: businessProfiles.id,
      ownerUserId: businessProfiles.ownerUserId,
      trustLevel: businessProfiles.trustLevel,
      createdAt: businessProfiles.createdAt,
      businessName: coalesceChildBusinessName,
      userPhone: users.phone,
      supportPhone: businessProfiles.supportPhone,
      contactPhone: businessProfiles.contactPhone,
      userFirstName: users.firstName,
      userLastName: users.lastName,
    };

    const base = () =>
      this.db.instance
        .select(businessSelect)
        .from(businessProfiles)
        .leftJoin(users, eq(users.id, businessProfiles.ownerUserId))
        .leftJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(equipmentBusinessProfiles, eq(equipmentBusinessProfiles.businessId, businessProfiles.id));

    const [rows, [{ total }]] = await Promise.all([
      base().where(where).orderBy(desc(businessProfiles.id)).limit(limit).offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(businessProfiles)
        .leftJoin(users, eq(users.id, businessProfiles.ownerUserId))
        .leftJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(equipmentBusinessProfiles, eq(equipmentBusinessProfiles.businessId, businessProfiles.id))
        .where(where),
    ]);

    const ids = rows.map((row) => row.businessId);
    const verifications = ids.length
      ? await this.db.instance
          .select({
            id: supplierTrustVerifications.id,
            businessId: supplierTrustVerifications.businessId,
            status: supplierTrustVerifications.status,
            kind: supplierTrustVerifications.kind,
            targetLevel: supplierTrustVerifications.targetLevel,
            rejectReason: supplierTrustVerifications.rejectReason,
            reviewedAt: supplierTrustVerifications.reviewedAt,
            createdAt: supplierTrustVerifications.createdAt,
          })
          .from(supplierTrustVerifications)
          .where(inArray(supplierTrustVerifications.businessId, ids))
          .orderBy(desc(supplierTrustVerifications.createdAt), desc(supplierTrustVerifications.id))
      : [];

    const latest = new Map<number, (typeof verifications)[number]>();
    for (const verification of verifications) {
      if (!latest.has(verification.businessId)) latest.set(verification.businessId, verification);
    }

    return {
      data: rows.map((row) => {
        const verification = latest.get(row.businessId);
        const platformOwned = row.ownerUserId == null;
        const userName = platformOwned
          ? "تحت مدیریت پلتفرم"
          : [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null;
        return {
          id: verification?.id ?? null,
          businessId: row.businessId,
          userId: row.ownerUserId,
          platformOwned,
          status: verification?.status ?? null,
          kind: verification?.kind ?? null,
          targetLevel: verification?.targetLevel ?? null,
          targetLabel: verification
            ? TRUST_LEVEL_LABELS[(verification.targetLevel as TrustLevel) ?? TRUST_LEVEL.VERIFIED] ?? null
            : null,
          rejectReason: verification?.rejectReason ?? null,
          reviewedAt: verification?.reviewedAt ?? null,
          createdAt: row.createdAt,
          businessName: row.businessName,
          trustLevel: row.trustLevel,
          userPhone: row.userPhone ?? row.supportPhone ?? row.contactPhone ?? null,
          userFirstName: row.userFirstName,
          userLastName: row.userLastName,
          userName,
        };
      }),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async adminFindOne(id: number) {
    return this.findById(id, true);
  }

  /** Admin-only: Zohal Shahkar — match user phone with submitted national ID. */
  async adminCheckShahkar(id: number) {
    const current = await this.findById(id, true);

    let nationalId =
      typeof current.nationalId === "string" ? current.nationalId.trim() : "";
    if (!nationalId && current.payload && typeof current.payload === "object") {
      const identity = (current.payload as { identity?: { nationalId?: unknown } })
        .identity;
      if (identity && typeof identity.nationalId === "string") {
        nationalId = identity.nationalId.trim();
      }
    }

    if (!nationalId) {
      throw new AppError("کد ملی در این درخواست ثبت نشده است.", 400);
    }
    if (!current.userPhone) {
      throw new AppError("شماره موبایل کاربر برای استعلام موجود نیست.", 400);
    }

    const result = await zohalShahkarInquiry(current.userPhone, nationalId);
    return {
      matched: result.matched,
      nationalId: result.nationalId,
      mobile: result.mobile,
      provider: result.provider,
      checkedAt: new Date().toISOString(),
      label: result.matched
        ? "کد ملی با شماره موبایل مطابقت دارد"
        : "کد ملی با شماره موبایل مطابقت ندارد",
    };
  }

  async adminReview(id: number, reviewerId: number, data: AdminSupplierTrustReviewBodyType) {
    const current = await this.findById(id, true);

    if (current.status !== "PENDING") {
      throw createErrorWithMessage(Errors.BadRequest, "فقط درخواست‌های در انتظار بررسی قابل تغییر هستند.");
    }

    if (data.status === "APPROVED") {
      if (current.kind === "SPECIALTY" && current.nationalId) {
        await assertNationalIdAvailableForUser(
          this.db.instance,
          String(current.nationalId),
          current.userId,
          { excludeVerificationId: id },
        );
      }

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

        // Keep the same owner's service profile in sync for cross-domain uniqueness.
        if (current.kind === "SPECIALTY" && current.nationalId) {
          await tx
            .update(serviceProfiles)
            .set({ nationalId: String(current.nationalId) })
            .where(
              and(eq(serviceProfiles.ownerUserId, current.userId), isNull(serviceProfiles.deletedAt)),
            );
        }
      });

      const label =
        TRUST_LEVEL_LABELS[(current.targetLevel as TrustLevel) ?? 2] ??
        `سطح ${current.targetLevel}`;

      void notificationServiceInstance.createForUser(current.userId, {
        type: "BUSINESS_APPLICATION",
        title: "ارتقای اعتبار تأیید شد",
        message: `پروفایل «${current.businessName ?? ""}» اکنون «${label}» است.`,
        actionUrl: `/profile/business`,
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
      type: "BUSINESS_APPLICATION",
      title:
        data.status === "CHANGES_REQUESTED"
          ? "درخواست اعتبار نیاز به اصلاح دارد"
          : "درخواست اعتبار رد شد",
      message: data.rejectReason!.trim(),
      actionUrl: `/profile/business`,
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

    const patch: { trustLevel: number; trustScore?: number | null } = {
      trustLevel: data.trustLevel,
    };
    if (data.trustScore !== undefined) {
      patch.trustScore = data.trustScore;
    } else if (data.trustLevel < TRUST_LEVEL.FEATURED) {
      patch.trustScore = null;
    }

    await this.db.instance.update(businessProfiles).set(patch).where(eq(businessProfiles.id, businessId));

    const previousLevel = (business.trustLevel ?? TRUST_LEVEL.BASE) as TrustLevel;
    const nextLabel = TRUST_LEVEL_LABELS[data.trustLevel as TrustLevel];
    if (previousLevel !== data.trustLevel) {
      const brandChild =
        await this.resolveGoodsChild(businessId);
      const businessName = brandChild?.name?.trim() || "کسب‌وکار";
      const upgraded = data.trustLevel > previousLevel;
      if (business.ownerUserId != null) void notificationServiceInstance.createForUser(business.ownerUserId, {
        type: "BUSINESS_APPLICATION",
        title: upgraded ? "سطح اعتبار ارتقا یافت" : "سطح اعتبار به‌روزرسانی شد",
        message:
          data.note?.trim() ||
          (upgraded
            ? `تبریک! پروفایل «${businessName}» اکنون «${nextLabel}» است.`
            : `سطح اعتبار پروفایل «${businessName}» به «${nextLabel}» تغییر کرد.`),
        actionUrl: `/profile/business`,
      });
    }

    return {
      id: businessId,
      trustLevel: data.trustLevel,
      trustScore: patch.trustScore !== undefined ? patch.trustScore : business.trustScore,
      trustLabel: TRUST_LEVEL_LABELS[data.trustLevel as TrustLevel],
      reviewedBy: reviewerId,
    };
  }

  private resolveNextStep(
    level: number,
    latest: {
      specialty: { status: string } | null;
      featured: { status: string } | null;
    },
  ) {
    if (level < TRUST_LEVEL.VERIFIED) {
      if (latest.specialty?.status === "PENDING") {
        return { kind: "SPECIALTY" as const, action: "WAIT" as const, label: "در انتظار بررسی مدارک" };
      }
      return {
        kind: "SPECIALTY" as const,
        action: "SUBMIT" as const,
        label: "ارسال مدارک برای دریافت نشان سبز",
      };
    }
    if (level < TRUST_LEVEL.FEATURED) {
      // Gold / top ranking is admin-assigned until paid self-serve launches.
      if (!SUPPLIER_FEATURED_SELF_SERVE_ENABLED) {
        return {
          kind: null,
          action: "DONE" as const,
          label: "نشان سبز فعال است. سطوح بالاتر توسط تیم اول کشاورز اختصاص داده می‌شود.",
        };
      }
      if (latest.featured?.status === "PENDING") {
        return { kind: "FEATURED" as const, action: "WAIT" as const, label: "در انتظار ارزیابی منتخب" };
      }
      return {
        kind: "FEATURED" as const,
        action: "SUBMIT" as const,
        label: "درخواست بررسی برای نشان طلایی",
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

  private async assertOwnedBusiness(userId: number, businessId: number) {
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
    return business;
  }

  private async resolveGoodsChild(businessId: number, kind?: BusinessKind) {
    if (kind) {
      const goodsKind = assertGoodsBusinessKind(kind);
      const table =
        goodsKind === "PRODUCT"
          ? productBusinessProfiles
          : goodsKind === "INPUTS"
            ? inputsBusinessProfiles
            : equipmentBusinessProfiles;
      const [row] = await this.db.instance.select().from(table).where(eq(table.businessId, businessId)).limit(1);
      return row ?? null;
    }

    const [[productChild], [inputsChild], [equipmentChild]] = await Promise.all([
      this.db.instance
        .select()
        .from(productBusinessProfiles)
        .where(eq(productBusinessProfiles.businessId, businessId))
        .limit(1),
      this.db.instance
        .select()
        .from(inputsBusinessProfiles)
        .where(eq(inputsBusinessProfiles.businessId, businessId))
        .limit(1),
      this.db.instance
        .select()
        .from(equipmentBusinessProfiles)
        .where(eq(equipmentBusinessProfiles.businessId, businessId))
        .limit(1),
    ]);

    return productChild ?? inputsChild ?? equipmentChild ?? null;
  }

  /** @deprecated Prefer resolveGoodsChild */
  private async resolveChild(businessId: number, kind?: BusinessKind) {
    if (isServiceProviderKind(kind)) return null;
    return this.resolveGoodsChild(businessId, kind);
  }

  private async findById(id: number, _withBusinessName = false) {
    const [row] = await this.db.instance
      .select({
        verification: supplierTrustVerifications,
        businessName: coalesceChildBusinessName,
        trustLevel: businessProfiles.trustLevel,
        trustScore: businessProfiles.trustScore,
        userPhone: users.phone,
        userFirstName: users.firstName,
        userLastName: users.lastName,
      })
      .from(supplierTrustVerifications)
      .innerJoin(businessProfiles, eq(supplierTrustVerifications.businessId, businessProfiles.id))
      .leftJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
      .leftJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
      .leftJoin(
        equipmentBusinessProfiles,
        eq(equipmentBusinessProfiles.businessId, businessProfiles.id),
      )
      .leftJoin(users, eq(supplierTrustVerifications.userId, users.id))
      .where(eq(supplierTrustVerifications.id, id))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    return {
      ...this.serialize(row.verification),
      businessName: row.businessName,
      currentTrustLevel: row.trustLevel,
      currentTrustScore: row.trustScore,
      userPhone: row.userPhone,
      userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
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
