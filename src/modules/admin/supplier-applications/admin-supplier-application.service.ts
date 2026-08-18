import type { AnyColumn } from "drizzle-orm";
import { and, asc, count, desc, eq, isNull, like, or, sql } from "drizzle-orm";

import {
  businessCombineProfiles,
  businessDroneProfiles,
  businessInputsProfiles,
  businessProfiles,
  businessSupplierProfiles,
  businessTypeMembers,
  businessTypes,
  supplierApplications,
  users,
} from "@/config";
import { createError, createErrorWithMessage, Errors, parseJsonArray, parseStringArray } from "@/common";
import { withDocumentUrls } from "@/common/utils/public-storage-path.utils";
import { slugify } from "@/common/utils/slug";
import type { DbOrTx } from "@/common/types/db.types";
import { DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { videoServiceInstance } from "@modules/video/video.service";
import { buildBusinessMedia } from "@modules/business/business-media.utils";

import { AdminUtils } from "@modules/admin/admin.utils";
import type {
  AdminSupplierApplicationListQueryType,
  AdminSupplierApplicationReviewBodyType,
} from "@modules/admin/supplier-applications/admin-supplier-application.dto";
import { businessTypeSlugForKind, equipmentCapabilitiesForKind, type BusinessKind } from "@modules/business/business-kind.utils";
import { parseActivityScopes, parseIdArray, parseSupplierRoles, splitActivityScopes } from "@modules/supplier-application/supplier-application.utils";

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: supplierApplications.createdAt,
  id: supplierApplications.id,
  status: supplierApplications.status,
};

export class AdminSupplierApplicationService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminSupplierApplicationListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: supplierApplications.id,
          userId: supplierApplications.userId,
          status: supplierApplications.status,
          applicationCategory: supplierApplications.applicationCategory,
          displayName: supplierApplications.displayName,
          contactPhone: supplierApplications.contactPhone,
          provinceId: supplierApplications.provinceId,
          cityId: supplierApplications.cityId,
          equipmentCapabilities: supplierApplications.equipmentCapabilities,
          rejectReason: supplierApplications.rejectReason,
          businessProfileId: supplierApplications.businessProfileId,
          reviewedAt: supplierApplications.reviewedAt,
          createdAt: supplierApplications.createdAt,
          updatedAt: supplierApplications.updatedAt,
          userPhone: users.phone,
          userFirstName: users.firstName,
          userLastName: users.lastName,
        })
        .from(supplierApplications)
        .leftJoin(users, eq(supplierApplications.userId, users.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(supplierApplications).where(where),
    ]);

    return {
      data: data.map((row) => ({
        ...row,
        userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
      })),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select({
        application: supplierApplications,
        userPhone: users.phone,
        userFirstName: users.firstName,
        userLastName: users.lastName,
      })
      .from(supplierApplications)
      .leftJoin(users, eq(supplierApplications.userId, users.id))
      .where(eq(supplierApplications.id, id))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const application = row.application;
    const documents = withDocumentUrls(
      parseJsonArray<{ path?: string; originalName?: string; mimeType?: string; size?: number; url?: string }>(
        application.documents,
      ),
    );
    const video = await videoServiceInstance.getForEntity("SUPPLIER_APPLICATION", id);
    const media = buildBusinessMedia({
      logoPath: application.logoPath,
      coverPath: application.coverPath,
      galleryPaths: application.galleryPaths,
      video,
    });

    return {
      ...application,
      offeredServices: parseStringArray(application.offeredServices),
      interestTags: parseStringArray(application.interestTags),
      supplierRoles: parseSupplierRoles(application.supplierRoles),
      kindPayload:
        application.kindPayload &&
        typeof application.kindPayload === "object" &&
        !Array.isArray(application.kindPayload)
          ? application.kindPayload
          : {},
      activityScopes: parseActivityScopes(application.activityScopes),
      ...splitActivityScopes(parseActivityScopes(application.activityScopes)),
      coverageProvinceIds: parseIdArray(application.coverageProvinceIds),
      coverageNationwide: Boolean(application.coverageNationwide),
      coverageExport: Boolean(application.coverageExport),
      equipmentCapabilities: parseJsonArray<"DRONE" | "COMBINE">(application.equipmentCapabilities).filter(
        (item): item is "DRONE" | "COMBINE" => item === "DRONE" || item === "COMBINE",
      ),
      logoPath: media.logoUrl,
      coverPath: media.coverUrl,
      galleryPaths: media.galleryUrls,
      media,
      video: media.video,
      videoPublicId: media.videoPublicId,
      documents,
      userPhone: row.userPhone,
      userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
    };
  }

  async review(id: number, reviewerId: number, data: AdminSupplierApplicationReviewBodyType) {
    const application = await this.findOne(id);

    if (application.status !== "PENDING") {
      throw createErrorWithMessage(Errors.BadRequest, "فقط درخواست‌های در انتظار بررسی قابل تغییر وضعیت هستند.");
    }

    if (data.status === "REJECTED" || data.status === "CHANGES_REQUESTED") {
      await this.db.instance
        .update(supplierApplications)
        .set({
          status: data.status,
          rejectReason: data.rejectReason!.trim(),
          reviewedBy: reviewerId,
          reviewedAt: new Date(),
        })
        .where(eq(supplierApplications.id, id));

      void notificationServiceInstance.createForUser(application.userId, {
        type: "BUSINESS_APPROVAL",
        title: data.status === "CHANGES_REQUESTED" ? "درخواست تأمین‌کننده نیاز به اصلاح دارد" : "درخواست تامین‌کننده رد شد",
        message:
          data.status === "CHANGES_REQUESTED"
            ? `درخواست «${application.displayName}» نیاز به اصلاح دارد.\nتوضیح: ${data.rejectReason!.trim()}`
            : `درخواست «${application.displayName}» تایید نشد.\nدلیل: ${data.rejectReason!.trim()}`,
        actionUrl: "/profile/business",
      });

      return this.findOne(id);
    }

    return this.db.instance.transaction(async (tx) => {
      const [locked] = await tx
        .select({
          id: supplierApplications.id,
          status: supplierApplications.status,
          businessProfileId: supplierApplications.businessProfileId,
        })
        .from(supplierApplications)
        .where(eq(supplierApplications.id, id))
        .limit(1);

      if (!locked || locked.status !== "PENDING") {
        throw createErrorWithMessage(Errors.BadRequest, "فقط درخواست‌های در انتظار بررسی قابل تغییر وضعیت هستند.");
      }

      if (locked.businessProfileId) {
        throw createErrorWithMessage(Errors.Conflict, "این درخواست قبلاً به یک کسب‌وکار متصل شده است.");
      }

      const [existingProfile] = await tx
        .select({ id: businessProfiles.id })
        .from(businessProfiles)
        .where(eq(businessProfiles.sourceApplicationId, id))
        .limit(1);

      if (existingProfile) {
        throw createErrorWithMessage(Errors.Conflict, "برای این درخواست قبلاً کسب‌وکار ایجاد شده است.");
      }

      const slug = await this.allocateUniqueSlug(tx, application.displayName);

      const [owner] = await tx
        .select({
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
          avatar: users.avatar,
        })
        .from(users)
        .where(eq(users.id, application.userId))
        .limit(1);

      const ownerName = `${owner?.firstName ?? ""} ${owner?.lastName ?? ""}`.trim() || owner?.phone || application.displayName;

      const kind = (application.applicationCategory ?? "SUPPLIER") as BusinessKind;

      const [existingKind] = await tx
        .select({ id: businessProfiles.id })
        .from(businessProfiles)
        .where(
          and(
            eq(businessProfiles.ownerUserId, application.userId),
            eq(businessProfiles.kind, kind),
            eq(businessProfiles.status, "ACTIVE"),
            isNull(businessProfiles.deletedAt),
          ),
        )
        .limit(1);

      if (existingKind) {
        throw createErrorWithMessage(Errors.Conflict, "برای این نوع خدمت قبلاً یک کسب‌وکار فعال دارید.");
      }

      const equipmentCapabilities = equipmentCapabilitiesForKind(kind);

      const galleryPaths = parseStringArray(application.galleryPaths);

      const [insertedProfile] = await tx
        .insert(businessProfiles)
        .values({
          ownerUserId: application.userId,
          name: application.displayName || ownerName,
          slug,
          kind,
          description: application.description,
          logoPath: application.logoPath ?? owner?.avatar ?? null,
          coverPath: application.coverPath ?? null,
          galleryPaths,
          contactPhone: application.contactPhone,
          contactEmail: application.contactEmail,
          websiteUrl: application.websiteUrl,
          instagramUrl: application.instagramUrl,
          telegramUrl: application.telegramUrl,
          whatsappPhone: application.whatsappPhone ?? null,
          addressLine: application.addressLine,
          latitude: application.latitude,
          longitude: application.longitude,
          serviceRadiusKm: application.serviceRadiusKm,
          operatingHours: application.operatingHours,
          offeredServices: application.offeredServices ?? [],
          yearsOfExperience: application.yearsOfExperience,
          licensesNotes: application.licensesNotes,
          insuranceNotes: application.insuranceNotes,
          equipmentCapabilities,
          provinceId: application.provinceId,
          cityId: application.cityId,
          coverageNotes: application.coverageNotes,
          status: "ACTIVE",
          trustLevel: 1,
          sourceApplicationId: id,
          lastActiveAt: new Date(),
          publishedAt: new Date(),
        })
        .$returningId();

      const linkedVideo = await videoServiceInstance.getForEntity("SUPPLIER_APPLICATION", id);
      if (linkedVideo?.publicId) {
        await videoServiceInstance.transferEntityLink(
          tx,
          application.userId,
          linkedVideo.publicId,
          { entityType: "SUPPLIER_APPLICATION", entityId: id },
          { entityType: "BUSINESS", entityId: insertedProfile.id },
        );
      }
      if (kind === "SUPPLIER") {
        await tx.insert(businessSupplierProfiles).values({
          businessId: insertedProfile.id,
          coverageNotes: application.coverageNotes ?? null,
          coverageProvinceIds: application.coverageProvinceIds ?? [],
          coverageNationwide: Boolean(application.coverageNationwide),
          coverageExport: Boolean(application.coverageExport),
          interestTags: application.interestTags ?? [],
          offeredServices: application.offeredServices ?? [],
          yearsOfExperience: application.yearsOfExperience ?? null,
          supplierRoles: application.supplierRoles ?? [],
          activityScopes: application.activityScopes ?? [],
          whatsappPhone: application.whatsappPhone ?? null,
          specialtyProfile: null,
          specialtyDocuments: [],
        });
      } else if (kind === "INPUTS") {
        const kindPayload =
          application.kindPayload &&
          typeof application.kindPayload === "object" &&
          !Array.isArray(application.kindPayload)
            ? (application.kindPayload as Record<string, unknown>)
            : {};
        const inputsCategories = Array.isArray(kindPayload.inputsCategories)
          ? kindPayload.inputsCategories.filter((item): item is string => typeof item === "string")
          : [];
        const inputsRoles = Array.isArray(kindPayload.inputsRoles)
          ? kindPayload.inputsRoles.filter((item): item is string => typeof item === "string")
          : [];
        await tx.insert(businessInputsProfiles).values({
          businessId: insertedProfile.id,
          coverageNotes: application.coverageNotes ?? null,
          coverageProvinceIds: application.coverageProvinceIds ?? [],
          coverageNationwide: Boolean(application.coverageNationwide),
          coverageExport: Boolean(application.coverageExport),
          interestTags: application.interestTags ?? [],
          offeredServices: application.offeredServices ?? [],
          yearsOfExperience: application.yearsOfExperience ?? null,
          inputsCategories,
          inputsRoles,
          activityScopes: application.activityScopes ?? [],
          whatsappPhone: application.whatsappPhone ?? null,
          specialtyProfile: null,
          specialtyDocuments: [],
        });
      } else if (kind === "DRONE") {
        await tx.insert(businessDroneProfiles).values({
          businessId: insertedProfile.id,
          licensesNotes: application.licensesNotes ?? null,
          insuranceNotes: application.insuranceNotes ?? null,
          offeredServices: application.offeredServices ?? [],
          yearsOfExperience: application.yearsOfExperience ?? null,
          defaultServiceRadiusKm: application.serviceRadiusKm ?? null,
        });
      } else {
        await tx.insert(businessCombineProfiles).values({
          businessId: insertedProfile.id,
          licensesNotes: application.licensesNotes ?? null,
          insuranceNotes: application.insuranceNotes ?? null,
          offeredServices: application.offeredServices ?? [],
          yearsOfExperience: application.yearsOfExperience ?? null,
          defaultServiceRadiusKm: application.serviceRadiusKm ?? null,
          supportedCrops: [],
        });
      }

      const typeId = await this.getBusinessTypeId(tx, businessTypeSlugForKind(kind));

      await tx.insert(businessTypeMembers).values({
        businessId: insertedProfile.id,
        typeId,
      });

      const [user] = await tx.select({ role: users.role }).from(users).where(eq(users.id, application.userId)).limit(1);

      if (user && user.role !== "ADMIN" && user.role !== "SUPER_ADMIN") {
        await tx.update(users).set({ role: "SERVICE_PROVIDER" }).where(eq(users.id, application.userId));
      }

      await tx
        .update(supplierApplications)
        .set({
          status: "APPROVED",
          businessProfileId: insertedProfile.id,
          rejectReason: null,
          reviewedBy: reviewerId,
          reviewedAt: new Date(),
        })
        .where(eq(supplierApplications.id, id));

      void notificationServiceInstance.createForUser(application.userId, {
        type: "BUSINESS_APPROVAL",
        title: "درخواست کسب‌وکار تایید شد",
        message: `درخواست «${application.displayName}» تایید شد. اکنون می‌توانید پروفایل تخصصی کسب‌وکار را تکمیل کنید.`,
        actionUrl: `/profile/business/${insertedProfile.id}`,
        metadata: { businessProfileId: insertedProfile.id },
      });

      return this.findOne(id);
    });
  }

  private async allocateUniqueSlug(tx: DbOrTx, name: string) {
    const base = slugify(name, "biz");
    let attempt = 0;

    while (attempt < 20) {
      const candidate = attempt === 0 ? base : `${base}-${attempt}`;
      const [existing] = await tx
        .select({ id: businessProfiles.id })
        .from(businessProfiles)
        .where(eq(businessProfiles.slug, candidate))
        .limit(1);

      if (!existing) return candidate;
      attempt += 1;
    }

    throw createError(Errors.Internal);
  }

  private async getBusinessTypeId(tx: DbOrTx, slug: string) {
    const [type] = await tx.select({ id: businessTypes.id }).from(businessTypes).where(eq(businessTypes.slug, slug)).limit(1);

    if (!type) {
      throw createErrorWithMessage(Errors.Internal, `نوع کسب‌وکار «${slug}» در سیستم یافت نشد.`);
    }

    return type.id;
  }

  private buildFilters(query: AdminSupplierApplicationListQueryType) {
    const { search, status, equipmentKind, applicationCategory } = query;

    return and(
      status ? eq(supplierApplications.status, status) : undefined,
      applicationCategory ? eq(supplierApplications.applicationCategory, applicationCategory) : undefined,
      equipmentKind
        ? sql`JSON_CONTAINS(COALESCE(${supplierApplications.equipmentCapabilities}, JSON_ARRAY()), ${`"${equipmentKind}"`})`
        : undefined,
      search
        ? or(like(supplierApplications.displayName, `%${search}%`), like(supplierApplications.contactPhone, `%${search}%`))
        : undefined,
    );
  }
}

export const adminSupplierApplicationService = new AdminSupplierApplicationService(dbServiceInstance);
