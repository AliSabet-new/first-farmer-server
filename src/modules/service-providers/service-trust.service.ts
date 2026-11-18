import { and, asc, count, desc, eq, inArray, isNull, like, or } from "drizzle-orm";
import type { AnyColumn } from "drizzle-orm";

import { serviceProfiles, serviceTrustVerifications, users } from "@/config";
import { createError, createErrorWithMessage, Errors, parseJsonArray } from "@/common";
import type { UploadedFileDetails } from "@/common/types/express";
import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { withDocumentUrls, toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { AdminUtils } from "@modules/admin/admin.utils";
import {
  assertNationalIdAvailableForUser,
  unlockRequestsFromApprovedApplication,
} from "@modules/business/national-id-uniqueness.utils";
import {
  buildServiceProviderSpecialtyForm,
  buildServiceProviderSpecialtyPrefill,
  parseServiceProviderSpecialtyProfile,
} from "@modules/business/service-provider-specialty.utils";
import { zohalShahkarInquiry } from "@modules/identity/zohal.client";
import {
  SERVICE_TRUST_LEVEL,
  SERVICE_TRUST_LEVEL_LABELS,
  toDocEntries,
  type DocEntry,
  type ServiceTrustLevel,
} from "@modules/service-providers/service-trust.constants";
import type {
  AdminServiceTrustListQueryType,
  AdminServiceTrustReviewBodyType,
  AdminSetServiceTrustLevelBodyType,
  CreateSpecialtyTrustVerificationSchemaType,
} from "@modules/service-providers/service-trust.dto";

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: serviceTrustVerifications.createdAt,
  id: serviceTrustVerifications.id,
  status: serviceTrustVerifications.status,
};

export class ServiceTrustService {
  constructor(private readonly db: DBService) {}

  async getMineSummary(userId: number) {
    const profile = await this.assertOwnedProfile(userId);
    const unlockedTrust = await unlockRequestsFromApprovedApplication(this.db.instance, {
      domain: "SERVICE",
      userId,
      profileId: profile.id,
      trustLevel: profile.trustLevel,
    });
    const rows = await this.db.instance
      .select()
      .from(serviceTrustVerifications)
      .where(
        and(
          eq(serviceTrustVerifications.serviceProfileId, profile.id),
          eq(serviceTrustVerifications.userId, userId),
        ),
      )
      .orderBy(desc(serviceTrustVerifications.createdAt));

    const specialty = rows.find((item) => item.kind === "SPECIALTY") ?? null;
    const level = (unlockedTrust ?? profile.trustLevel ?? SERVICE_TRUST_LEVEL.BASE) as ServiceTrustLevel;
    const serializedSpecialty = specialty ? this.serialize(specialty) : null;
    const existingProfile =
      serializedSpecialty?.payload && typeof serializedSpecialty.payload === "object"
        ? (serializedSpecialty.payload as { specialtyProfile?: unknown }).specialtyProfile
        : profile.specialtyPayload;

    const prefill = buildServiceProviderSpecialtyPrefill({
      description: profile.description,
      interestTags: profile.interestTags,
      yearsOfExperience: profile.yearsOfExperience,
      coverageNotes: profile.coverageNotes,
      specialtyProfile: existingProfile,
      categories: profile.categories,
    });

    return {
      trustLevel: level,
      trustLabel: SERVICE_TRUST_LEVEL_LABELS[level] ?? SERVICE_TRUST_LEVEL_LABELS[1],
      specialtyReviewStatus: serializedSpecialty?.status ?? "NONE",
      specialtyRejectReason:
        serializedSpecialty?.status === "REJECTED" ||
        serializedSpecialty?.status === "CHANGES_REQUESTED"
          ? serializedSpecialty.rejectReason ?? null
          : null,
      specialtyCompletedAt:
        serializedSpecialty?.status === "APPROVED" ? serializedSpecialty.reviewedAt ?? null : null,
      domain: "SERVICE_PROVIDER" as const,
      specialtyForm: buildServiceProviderSpecialtyForm(profile.categories),
      prefill,
      specialty: serializedSpecialty,
      nextStep: this.resolveNextStep(level, serializedSpecialty),
    };
  }

  async createSpecialty(
    userId: number,
    body: CreateSpecialtyTrustVerificationSchemaType,
    documents: UploadedFileDetails[] = [],
  ) {
    const profile = await this.assertOwnedProfile(userId);
    if (profile.status !== "ACTIVE") {
      throw new AppError("فقط پروفایل خدمات فعال می‌تواند درخواست ارتقا اعتماد بدهد.", 400);
    }
    const level = profile.trustLevel ?? SERVICE_TRUST_LEVEL.BASE;
    if (level >= SERVICE_TRUST_LEVEL.VERIFIED) {
      throw new AppError("این پروفایل قبلاً نشان تأیید دریافت کرده است.", 409);
    }

    await this.assertNoBlockingRequest(profile.id);
    await assertNationalIdAvailableForUser(this.db.instance, body.nationalId, userId, {
      excludeServiceProfileId: profile.id,
    });

    let specialtyProfile: Record<string, unknown>;
    try {
      specialtyProfile = parseServiceProviderSpecialtyProfile(
        body.specialtyProfile ?? {},
      ) as Record<string, unknown>;
    } catch (err) {
      throw new AppError(err instanceof Error ? err.message : "اطلاعات تخصصی نامعتبر است", 400);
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
      domain: "SERVICE_PROVIDER",
    };

    const [inserted] = await this.db.instance
      .insert(serviceTrustVerifications)
      .values({
        serviceProfileId: profile.id,
        userId,
        status: "PENDING",
        kind: "SPECIALTY",
        targetLevel: SERVICE_TRUST_LEVEL.VERIFIED,
        payload,
        documents: docEntries,
        nationalId: body.nationalId,
        videoPath: null,
      })
      .$returningId();

    return this.findById(inserted.id);
  }

  async adminFind(query: AdminServiceTrustListQueryType) {
    const { page, limit, sort, order, status, search } = query;
    const where = and(
      eq(serviceTrustVerifications.kind, "SPECIALTY"),
      status ? eq(serviceTrustVerifications.status, status) : undefined,
      search
        ? or(
            persianContainsWhere(
              [serviceProfiles.name, users.firstName, users.lastName],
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
          id: serviceTrustVerifications.id,
          serviceProfileId: serviceTrustVerifications.serviceProfileId,
          userId: serviceTrustVerifications.userId,
          status: serviceTrustVerifications.status,
          kind: serviceTrustVerifications.kind,
          targetLevel: serviceTrustVerifications.targetLevel,
          nationalId: serviceTrustVerifications.nationalId,
          rejectReason: serviceTrustVerifications.rejectReason,
          reviewedAt: serviceTrustVerifications.reviewedAt,
          createdAt: serviceTrustVerifications.createdAt,
          serviceName: serviceProfiles.name,
          trustLevel: serviceProfiles.trustLevel,
          userPhone: users.phone,
          userFirstName: users.firstName,
          userLastName: users.lastName,
        })
        .from(serviceTrustVerifications)
        .innerJoin(serviceProfiles, eq(serviceTrustVerifications.serviceProfileId, serviceProfiles.id))
        .leftJoin(users, eq(serviceTrustVerifications.userId, users.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(serviceTrustVerifications)
        .innerJoin(serviceProfiles, eq(serviceTrustVerifications.serviceProfileId, serviceProfiles.id))
        .leftJoin(users, eq(serviceTrustVerifications.userId, users.id))
        .where(where),
    ]);

    return {
      data: data.map((row) => ({
        ...row,
        userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
        targetLabel: SERVICE_TRUST_LEVEL_LABELS[(row.targetLevel as ServiceTrustLevel) ?? 2] ?? null,
      })),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async adminFindOne(id: number) {
    return this.findById(id, true);
  }

  async adminCheckShahkar(id: number) {
    const current = await this.findById(id, true);

    let nationalId = typeof current.nationalId === "string" ? current.nationalId.trim() : "";
    if (!nationalId && current.payload && typeof current.payload === "object") {
      const identity = (current.payload as { identity?: { nationalId?: unknown } }).identity;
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

  async adminReview(id: number, reviewerId: number, data: AdminServiceTrustReviewBodyType) {
    const current = await this.findById(id, true);

    if (current.status !== "PENDING") {
      throw createErrorWithMessage(Errors.BadRequest, "فقط درخواست‌های در انتظار بررسی قابل تغییر هستند.");
    }

    if (data.status === "APPROVED") {
      if (current.nationalId) {
        await assertNationalIdAvailableForUser(
          this.db.instance,
          String(current.nationalId),
          current.userId,
          {
            excludeServiceVerificationId: id,
            excludeServiceProfileId: current.serviceProfileId,
          },
        );
      }

      const specialtyProfile =
        current.payload &&
        typeof current.payload === "object" &&
        (current.payload as { specialtyProfile?: unknown }).specialtyProfile &&
        typeof (current.payload as { specialtyProfile?: unknown }).specialtyProfile === "object"
          ? ((current.payload as { specialtyProfile: Record<string, unknown> }).specialtyProfile ?? {})
          : {};

      await this.db.instance.transaction(async (tx) => {
        await tx
          .update(serviceTrustVerifications)
          .set({
            status: "APPROVED",
            rejectReason: null,
            reviewedBy: reviewerId,
            reviewedAt: new Date(),
          })
          .where(eq(serviceTrustVerifications.id, id));

        const profilePatch: Record<string, unknown> = {
          trustLevel: current.targetLevel || SERVICE_TRUST_LEVEL.VERIFIED,
        };
        if (current.nationalId) profilePatch.nationalId = String(current.nationalId);
        if (typeof specialtyProfile.about === "string" && specialtyProfile.about.trim().length >= 10) {
          profilePatch.description = specialtyProfile.about.trim();
        }
        if (Array.isArray(specialtyProfile.interestTags)) {
          profilePatch.interestTags = specialtyProfile.interestTags
            .map(String)
            .filter(Boolean)
            .slice(0, 30);
        }
        profilePatch.specialtyPayload = {
          ...specialtyProfile,
          domain: "SERVICE_PROVIDER",
        };

        await tx
          .update(serviceProfiles)
          .set(profilePatch)
          .where(eq(serviceProfiles.id, current.serviceProfileId));
      });

      const label =
        SERVICE_TRUST_LEVEL_LABELS[(current.targetLevel as ServiceTrustLevel) ?? 2] ??
        `سطح ${current.targetLevel}`;

      void notificationServiceInstance.createForUser(current.userId, {
        type: "BUSINESS_APPLICATION",
        title: "ارتقای اعتبار تأیید شد",
        message: `پروفایل «${current.serviceName ?? ""}» اکنون «${label}» است.`,
        actionUrl: `/profile/service`,
      });

      return this.findById(id, true);
    }

    await this.db.instance
      .update(serviceTrustVerifications)
      .set({
        status: data.status,
        rejectReason: data.rejectReason!.trim(),
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
      })
      .where(eq(serviceTrustVerifications.id, id));

    void notificationServiceInstance.createForUser(current.userId, {
      type: "BUSINESS_APPLICATION",
      title:
        data.status === "CHANGES_REQUESTED"
          ? "درخواست اعتبار نیاز به اصلاح دارد"
          : "درخواست اعتبار رد شد",
      message: data.rejectReason!.trim(),
      actionUrl: `/profile/service/complete`,
    });

    return this.findById(id, true);
  }

  async adminSetTrustLevel(
    serviceProfileId: number,
    reviewerId: number,
    data: AdminSetServiceTrustLevelBodyType,
  ) {
    const [profile] = await this.db.instance
      .select()
      .from(serviceProfiles)
      .where(and(eq(serviceProfiles.id, serviceProfileId), isNull(serviceProfiles.deletedAt)))
      .limit(1);

    if (!profile) throw createError(Errors.NotFound);

    await this.db.instance
      .update(serviceProfiles)
      .set({ trustLevel: data.trustLevel })
      .where(eq(serviceProfiles.id, serviceProfileId));

    const previousLevel = (profile.trustLevel ?? SERVICE_TRUST_LEVEL.BASE) as ServiceTrustLevel;
    const nextLabel = SERVICE_TRUST_LEVEL_LABELS[data.trustLevel as ServiceTrustLevel];
    if (previousLevel !== data.trustLevel) {
      const upgraded = data.trustLevel > previousLevel;
      void notificationServiceInstance.createForUser(profile.ownerUserId, {
        type: "BUSINESS_APPLICATION",
        title: upgraded ? "سطح اعتبار ارتقا یافت" : "سطح اعتبار به‌روزرسانی شد",
        message:
          data.note?.trim() ||
          (upgraded
            ? `تبریک! پروفایل «${profile.name}» اکنون «${nextLabel}» است.`
            : `سطح اعتبار پروفایل «${profile.name}» به «${nextLabel}» تغییر کرد.`),
        actionUrl: `/profile/service`,
      });
    }

    return {
      id: serviceProfileId,
      trustLevel: data.trustLevel,
      trustLabel: SERVICE_TRUST_LEVEL_LABELS[data.trustLevel as ServiceTrustLevel],
      reviewedBy: reviewerId,
    };
  }

  private resolveNextStep(
    level: number,
    specialty: { status: string } | null,
  ) {
    if (level < SERVICE_TRUST_LEVEL.VERIFIED) {
      if (specialty?.status === "PENDING") {
        return { action: "WAIT" as const, label: "در انتظار بررسی مدارک" };
      }
      if (specialty?.status === "CHANGES_REQUESTED" || specialty?.status === "REJECTED") {
        return {
          action: "SUBMIT" as const,
          label: "اصلاح اطلاعات و ارسال مجدد",
        };
      }
      return {
        action: "SUBMIT" as const,
        label: "تکمیل اطلاعات برای دریافت نشان تأیید",
      };
    }
    return { action: "DONE" as const, label: "نشان تأیید فعال است" };
  }

  private async assertNoBlockingRequest(serviceProfileId: number) {
    const [blocking] = await this.db.instance
      .select({ id: serviceTrustVerifications.id })
      .from(serviceTrustVerifications)
      .where(
        and(
          eq(serviceTrustVerifications.serviceProfileId, serviceProfileId),
          eq(serviceTrustVerifications.kind, "SPECIALTY"),
          inArray(serviceTrustVerifications.status, ["PENDING", "APPROVED"]),
        ),
      )
      .limit(1);

    if (blocking) {
      throw new AppError("یک درخواست تأیید در جریان یا تأیید شده دارید.", 409);
    }
  }

  private async assertOwnedProfile(userId: number) {
    const [profile] = await this.db.instance
      .select()
      .from(serviceProfiles)
      .where(and(eq(serviceProfiles.ownerUserId, userId), isNull(serviceProfiles.deletedAt)))
      .limit(1);

    if (!profile) throw new AppError("پروفایل خدمات‌دهنده یافت نشد.", 404);
    return profile;
  }

  private async findById(id: number, _withProfileName = false) {
    const [row] = await this.db.instance
      .select({
        verification: serviceTrustVerifications,
        serviceName: serviceProfiles.name,
        trustLevel: serviceProfiles.trustLevel,
        userPhone: users.phone,
        userFirstName: users.firstName,
        userLastName: users.lastName,
      })
      .from(serviceTrustVerifications)
      .innerJoin(serviceProfiles, eq(serviceTrustVerifications.serviceProfileId, serviceProfiles.id))
      .leftJoin(users, eq(serviceTrustVerifications.userId, users.id))
      .where(eq(serviceTrustVerifications.id, id))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    return {
      ...this.serialize(row.verification),
      serviceName: row.serviceName,
      currentTrustLevel: row.trustLevel,
      userPhone: row.userPhone,
      userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
    };
  }

  private serialize(row: typeof serviceTrustVerifications.$inferSelect) {
    const documents = withDocumentUrls(parseJsonArray<DocEntry>(row.documents));
    return {
      ...row,
      documents,
      videoUrl: row.videoPath ? toPublicStoragePath(row.videoPath) : null,
      targetLabel: SERVICE_TRUST_LEVEL_LABELS[(row.targetLevel as ServiceTrustLevel) ?? 2] ?? null,
    };
  }
}

export const serviceTrustServiceInstance = new ServiceTrustService(dbServiceInstance);
