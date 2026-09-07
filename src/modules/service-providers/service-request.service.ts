import { and, count, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { randomUUID } from "crypto";

import {
  businessProfiles,
  serviceBusinessProfiles,
  serviceJobEvents,
  serviceOfferings,
  servicePresence,
  serviceQuoteMedia,
  serviceQuotes,
  serviceRequestMedia,
  serviceRequests,
  users,
} from "@/config";
import { ErrorDefinitions, parseStringArray, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { conversationServiceInstance } from "@modules/conversation";
import { businessServiceInstance } from "@modules/business/business.service";
import type {
  AdminReviewServiceRequestSchemaType,
  AdminServiceRequestQuerySchemaType,
  CreateServiceQuoteSchemaType,
  CreateServiceRequestSchemaType,
  PatchServiceRequestStatusSchemaType,
  ServiceRequestMineQuerySchemaType,
  UpdateServiceQuoteSchemaType,
} from "@modules/service-providers/service.dto";
import {
  buildServiceMatchProfile,
  providerMatchesOpenRequest,
} from "@modules/service-providers/service-matching.utils";
import {
  normalizeMediaPaths,
  parseSpecialtyJson,
  toPublicMediaUrl,
} from "@modules/service-providers/service.utils";
import { parseCoord as parseGeoCoord } from "@modules/service-providers/service-geo.utils";
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";
import { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";
import { servicePresenceServiceInstance } from "@modules/service-providers/service-presence.service";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";

type RequestRow = typeof serviceRequests.$inferSelect;

export class ServiceRequestService {
  constructor(private readonly db: DBService) {}

  async create(userId: number, data: CreateServiceRequestSchemaType, mediaPaths: string[]) {
    let provinceId: number | null = null;
    let cityId: number | null = data.cityId ?? null;
    if (cityId != null) {
      const city = await locationServiceInstance.resolveCity(this.db.instance, cityId);
      if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);
      provinceId = city.provinceId;
      cityId = city.cityId;
    }

    let targetBusinessId = data.targetBusinessId ?? null;
    let targetOfferingId = data.targetOfferingId ?? null;

    if (targetOfferingId != null) {
      const [offering] = await this.db.instance
        .select()
        .from(serviceOfferings)
        .where(
          and(
            eq(serviceOfferings.id, targetOfferingId),
            eq(serviceOfferings.status, "ACTIVE"),
            isNull(serviceOfferings.deletedAt),
          ),
        )
        .limit(1);
      if (!offering) throw new AppError("خدمت هدف یافت نشد.", 404);
      if (offering.category !== data.category) {
        throw new AppError("دسته درخواست با خدمت هدف هم‌خوان نیست.", 400);
      }
      targetBusinessId = offering.businessId;
    }

    if (data.visibility === "DIRECT" && targetBusinessId != null) {
      await businessServiceInstance.requireActiveChild("SERVICE", targetBusinessId);
    }

    const publicId = randomUUID();
    const [inserted] = await this.db.instance
      .insert(serviceRequests)
      .values({
        publicId,
        requesterUserId: userId,
        category: data.category,
        visibility: data.visibility,
        targetBusinessId,
        targetOfferingId,
        title: data.title.trim(),
        description: data.description?.trim() || null,
        provinceId,
        cityId,
        jobLatitude: data.jobLatitude != null ? toDecimalString(data.jobLatitude) : null,
        jobLongitude: data.jobLongitude != null ? toDecimalString(data.jobLongitude) : null,
        jobAddress: data.jobAddress?.trim() || null,
        windowFrom: data.windowFrom ?? null,
        windowTo: data.windowTo ?? null,
        areaHectare: data.areaHectare != null ? toDecimalString(data.areaHectare) : null,
        estimatedDurationHours:
          data.estimatedDurationHours != null ? toDecimalString(data.estimatedDurationHours) : null,
        preferredPricingBasis: data.preferredPricingBasis ?? null,
        budgetAmount: data.budgetAmount != null ? toDecimalString(data.budgetAmount) : null,
        specialtyJson: data.specialtyJson ?? {},
        status: "OPEN",
        approvalStatus: "APPROVED",
        deadlineAt: data.deadlineAt ?? null,
        providerUnread: true,
      })
      .$returningId();

    await this.replaceRequestMedia(inserted.id, mediaPaths);
    await this.notifyProvidersForRequest(inserted.id);
    return this.getByIdForUser(userId, inserted.id);
  }

  async listMine(userId: number, query: ServiceRequestMineQuerySchemaType) {
    const { page, limit, category, status, role } = query;

    if (role === "provider") {
      const { parent } = await businessServiceInstance.requireActiveServiceBusiness(userId);
      const where = and(
        isNull(serviceRequests.deletedAt),
        isNull(serviceRequests.providerDeletedAt),
        category ? eq(serviceRequests.category, category) : undefined,
        status ? eq(serviceRequests.status, status) : undefined,
        or(
          eq(serviceRequests.targetBusinessId, parent.id),
          and(
            eq(serviceRequests.visibility, "OPEN"),
            inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
          ),
          sql`EXISTS (
            SELECT 1 FROM service_quotes q
            WHERE q.request_id = ${serviceRequests.id}
              AND q.business_id = ${parent.id}
              AND q.deleted_at IS NULL
          )`,
        ),
      );

      const [rows, [{ total }]] = await Promise.all([
        this.db.instance
          .select()
          .from(serviceRequests)
          .where(where)
          .orderBy(desc(serviceRequests.createdAt))
          .limit(limit)
          .offset(page * limit),
        this.db.instance.select({ total: count() }).from(serviceRequests).where(where),
      ]);

      // Filter OPEN inbox to coverage matches in memory (keeps SQL simpler / portable).
      const child = await businessServiceInstance.findServiceChild(parent.id);
      const profile = child
        ? buildServiceMatchProfile({
            businessId: parent.id,
            categories: child.categories,
            coverageProvinceIds: child.coverageProvinceIds,
            coverageNationwide: child.coverageNationwide,
            defaultServiceRadiusKm: child.defaultServiceRadiusKm,
            cityId: child.cityId,
            provinceId: child.provinceId,
            latitude: child.latitude,
            longitude: child.longitude,
          })
        : null;

      const filtered = rows.filter((row) => {
        if (row.targetBusinessId === parent.id) return true;
        if (row.visibility !== "OPEN") return true;
        if (!profile) return false;
        return providerMatchesOpenRequest(profile, {
          category: row.category,
          provinceId: row.provinceId,
          jobLatitude: parseGeoCoord(row.jobLatitude),
          jobLongitude: parseGeoCoord(row.jobLongitude),
        });
      });

      return {
        data: await Promise.all(filtered.map((row) => this.serializeRequest(row))),
        pagination: buildPagePagination(page, limit, total),
      };
    }

    const where = and(
      eq(serviceRequests.requesterUserId, userId),
      isNull(serviceRequests.deletedAt),
      isNull(serviceRequests.requesterDeletedAt),
      category ? eq(serviceRequests.category, category) : undefined,
      status ? eq(serviceRequests.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(serviceRequests)
        .where(where)
        .orderBy(desc(serviceRequests.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(serviceRequests).where(where),
    ]);

    return {
      data: await Promise.all(rows.map((row) => this.serializeRequest(row))),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getByIdForUser(userId: number, id: number) {
    const row = await this.requireRequest(id);
    const isRequester = row.requesterUserId === userId;
    let isProvider = false;
    if (!isRequester) {
      const parent = await businessServiceInstance.findParentByOwner(userId);
      if (parent) {
        const [quote] = await this.db.instance
          .select({ id: serviceQuotes.id })
          .from(serviceQuotes)
          .where(
            and(
              eq(serviceQuotes.requestId, id),
              eq(serviceQuotes.businessId, parent.id),
              isNull(serviceQuotes.deletedAt),
            ),
          )
          .limit(1);
        isProvider = row.targetBusinessId === parent.id || Boolean(quote);
      }
    }
    if (!isRequester && !isProvider) {
      // OPEN requests visible to matching providers
      try {
        const { parent, child } = await businessServiceInstance.requireActiveServiceBusiness(userId);
        const profile = buildServiceMatchProfile({
          businessId: parent.id,
          categories: child.categories,
          coverageProvinceIds: child.coverageProvinceIds,
          coverageNationwide: child.coverageNationwide,
          defaultServiceRadiusKm: child.defaultServiceRadiusKm,
          cityId: child.cityId,
          provinceId: child.provinceId,
          latitude: child.latitude,
          longitude: child.longitude,
        });
        if (
          row.visibility === "OPEN" &&
          ["OPEN", "QUOTED"].includes(row.status) &&
          providerMatchesOpenRequest(profile, {
            category: row.category,
            provinceId: row.provinceId,
            jobLatitude: parseGeoCoord(row.jobLatitude),
            jobLongitude: parseGeoCoord(row.jobLongitude),
          })
        ) {
          isProvider = true;
        }
      } catch {
        /* not a provider */
      }
    }
    if (!isRequester && !isProvider) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const quotes = await this.listQuotes(id);
    const base = await this.serializeRequest(row);
    let conversationPublicId: string | null = null;
    if (["ACCEPTED", "IN_PROGRESS", "COMPLETED"].includes(row.status)) {
      try {
        const map =
          await conversationServiceInstance.findSupplyConversationPublicIds(
            "SERVICE_REQUEST",
            [id],
          );
        conversationPublicId = map.get(id) ?? null;
      } catch {
        conversationPublicId = null;
      }
    }
    return { ...base, quotes, conversationPublicId };
  }

  async createQuote(userId: number, requestId: number, data: CreateServiceQuoteSchemaType, mediaPaths: string[]) {
    const { parent, child } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    const request = await this.requireRequest(requestId);
    if (!["OPEN", "QUOTED"].includes(request.status)) {
      throw new AppError("امکان ثبت پیشنهاد برای این درخواست وجود ندارد.", 409);
    }
    if (request.visibility === "DIRECT" && request.targetBusinessId !== parent.id) {
      throw new AppError("این درخواست مستقیم متعلق به شما نیست.", 403);
    }

    const categories = parseStringArray(child.categories);
    if (!categories.includes(request.category)) {
      throw new AppError("دسته این درخواست در پروفایل شما فعال نیست.", 403);
    }

    if (data.offeringId != null) {
      const offering = await serviceOfferingServiceInstance.requireOwnedOffering(parent.id, data.offeringId);
      if (offering.category !== request.category) {
        throw new AppError("خدمت انتخاب‌شده با دسته درخواست هم‌خوان نیست.", 400);
      }
    }

    const [existing] = await this.db.instance
      .select({ id: serviceQuotes.id })
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.requestId, requestId),
          eq(serviceQuotes.businessId, parent.id),
          eq(serviceQuotes.status, "PENDING"),
          isNull(serviceQuotes.deletedAt),
        ),
      )
      .limit(1);
    if (existing) throw new AppError("پیشنهاد باز برای این درخواست دارید.", 409);

    const [inserted] = await this.db.instance
      .insert(serviceQuotes)
      .values({
        requestId,
        businessId: parent.id,
        offeringId: data.offeringId ?? request.targetOfferingId ?? null,
        price: toDecimalString(data.price)!,
        pricingBasis: data.pricingBasis,
        currency: data.currency,
        proposedWindowFrom: data.proposedWindowFrom ?? null,
        proposedWindowTo: data.proposedWindowTo ?? null,
        includesOperator: data.includesOperator ?? true,
        message: data.message?.trim() || null,
        specialtyJson: data.specialtyJson ?? {},
        status: "PENDING",
      })
      .$returningId();

    await this.replaceQuoteMedia(inserted.id, mediaPaths);
    await this.db.instance
      .update(serviceRequests)
      .set({
        status: request.status === "OPEN" ? "QUOTED" : request.status,
        quoteCount: sql`${serviceRequests.quoteCount} + 1`,
        requesterUnread: true,
      })
      .where(eq(serviceRequests.id, requestId));

    await notificationServiceInstance.createForUser(request.requesterUserId, {
      type: "SERVICE_QUOTE",
      title: "پیشنهاد جدید برای درخواست خدمات",
      message: `${child.name}: پیشنهاد قیمت ثبت شد.`,
      actionUrl: `/services/jobs/${requestId}`,
      metadata: { requestId, quoteId: inserted.id },
    });

    return this.getQuote(inserted.id);
  }

  async updateQuote(userId: number, quoteId: number, data: UpdateServiceQuoteSchemaType) {
    const { parent } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    const quote = await this.requireOwnedQuote(parent.id, quoteId);
    if (quote.status !== "PENDING") throw new AppError("فقط پیشنهاد در انتظار قابل ویرایش است.", 409);

    const payload: Record<string, unknown> = {};
    if (data.price !== undefined) payload.price = toDecimalString(data.price);
    if (data.pricingBasis !== undefined) payload.pricingBasis = data.pricingBasis;
    if (data.currency !== undefined) payload.currency = data.currency;
    if (data.proposedWindowFrom !== undefined) payload.proposedWindowFrom = data.proposedWindowFrom;
    if (data.proposedWindowTo !== undefined) payload.proposedWindowTo = data.proposedWindowTo;
    if (data.includesOperator !== undefined) payload.includesOperator = data.includesOperator;
    if (data.message !== undefined) payload.message = data.message?.trim() || null;
    if (data.specialtyJson !== undefined) payload.specialtyJson = data.specialtyJson;
    if (data.offeringId !== undefined) {
      if (data.offeringId != null) {
        await serviceOfferingServiceInstance.requireOwnedOffering(parent.id, data.offeringId);
      }
      payload.offeringId = data.offeringId;
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(serviceQuotes).set(payload).where(eq(serviceQuotes.id, quoteId));
    }
    return this.getQuote(quoteId);
  }

  async withdrawQuote(userId: number, quoteId: number) {
    const { parent } = await businessServiceInstance.requireActiveServiceBusiness(userId);
    const quote = await this.requireOwnedQuote(parent.id, quoteId);
    if (quote.status !== "PENDING") throw new AppError("فقط پیشنهاد در انتظار قابل انصراف است.", 409);
    await this.db.instance
      .update(serviceQuotes)
      .set({ status: "WITHDRAWN", withdrawnAt: new Date() })
      .where(eq(serviceQuotes.id, quoteId));
    return this.getQuote(quoteId);
  }

  async acceptQuote(userId: number, requestId: number, quoteId: number) {
    const request = await this.requireRequest(requestId);
    if (request.requesterUserId !== userId) throw new AppError(...ErrorDefinitions.Http.Forbidden);
    if (!["OPEN", "QUOTED"].includes(request.status)) {
      throw new AppError("این درخواست دیگر قابل پذیرش پیشنهاد نیست.", 409);
    }

    const [quote] = await this.db.instance
      .select()
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.id, quoteId),
          eq(serviceQuotes.requestId, requestId),
          eq(serviceQuotes.status, "PENDING"),
          isNull(serviceQuotes.deletedAt),
        ),
      )
      .limit(1);
    if (!quote) throw new AppError("پیشنهاد یافت نشد.", 404);

    await this.db.instance.transaction(async (tx) => {
      await tx
        .update(serviceQuotes)
        .set({ status: "ACCEPTED", acceptedAt: new Date() })
        .where(eq(serviceQuotes.id, quoteId));
      await tx
        .update(serviceQuotes)
        .set({ status: "REJECTED", rejectedAt: new Date() })
        .where(
          and(
            eq(serviceQuotes.requestId, requestId),
            eq(serviceQuotes.status, "PENDING"),
            sql`${serviceQuotes.id} <> ${quoteId}`,
          ),
        );
      await tx
        .update(serviceRequests)
        .set({
          status: "ACCEPTED",
          acceptedQuoteId: quoteId,
          targetBusinessId: quote.businessId,
          targetOfferingId: quote.offeringId,
          providerUnread: true,
        })
        .where(eq(serviceRequests.id, requestId));
      await tx.insert(serviceJobEvents).values({
        requestId,
        quoteId,
        actorUserId: userId,
        fromStatus: request.status,
        toStatus: "ACCEPTED",
        note: "Quote accepted",
      });
    });

    const [owner] = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId, name: serviceBusinessProfiles.name })
      .from(businessProfiles)
      .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, businessProfiles.id))
      .where(eq(businessProfiles.id, quote.businessId))
      .limit(1);

    if (owner) {
      await notificationServiceInstance.createForUser(owner.ownerUserId, {
        type: "SERVICE_JOB",
        title: "پیشنهاد خدمات شما پذیرفته شد",
        message: `درخواست «${request.title}» پذیرفته شد.`,
        actionUrl: `/services/jobs/${requestId}`,
        metadata: { requestId, quoteId },
      });

      try {
        await conversationServiceInstance.findOrCreateServiceConversation(
          userId,
          userId,
          owner.ownerUserId,
          requestId,
          `خدمات: ${request.title}`,
        );
      } catch {
        /* conversation optional if helper not ready */
      }
    }

    return this.getByIdForUser(userId, requestId);
  }

  async rejectQuote(userId: number, requestId: number, quoteId: number) {
    const request = await this.requireRequest(requestId);
    if (request.requesterUserId !== userId) throw new AppError(...ErrorDefinitions.Http.Forbidden);
    const [quote] = await this.db.instance
      .select()
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.id, quoteId),
          eq(serviceQuotes.requestId, requestId),
          eq(serviceQuotes.status, "PENDING"),
          isNull(serviceQuotes.deletedAt),
        ),
      )
      .limit(1);
    if (!quote) throw new AppError("پیشنهاد یافت نشد.", 404);
    await this.db.instance
      .update(serviceQuotes)
      .set({ status: "REJECTED", rejectedAt: new Date() })
      .where(eq(serviceQuotes.id, quoteId));
    return this.getByIdForUser(userId, requestId);
  }

  async patchStatus(userId: number, requestId: number, data: PatchServiceRequestStatusSchemaType) {
    const request = await this.requireRequest(requestId);
    const parent = await businessServiceInstance.findParentByOwner(userId);
    const isRequester = request.requesterUserId === userId;
    const isProvider = parent != null && request.targetBusinessId === parent.id;
    if (!isRequester && !isProvider) throw new AppError(...ErrorDefinitions.Http.Forbidden);

    const from = request.status;
    const to = data.status;

    const allowed =
      (from === "ACCEPTED" && to === "IN_PROGRESS" && isProvider) ||
      (from === "IN_PROGRESS" && to === "COMPLETED" && (isProvider || isRequester)) ||
      (["OPEN", "QUOTED", "ACCEPTED", "IN_PROGRESS"].includes(from) && to === "CANCELLED");

    if (!allowed) throw new AppError("تغییر وضعیت مجاز نیست.", 409);

    const liveConfig = getServiceCategoryConfig(request.category);
    if (
      from === "ACCEPTED" &&
      to === "IN_PROGRESS" &&
      liveConfig.locationPolicy === "LIVE" &&
      liveConfig.supportsLivePresence
    ) {
      const lat = parseGeoCoord(request.jobLatitude);
      const lng = parseGeoCoord(request.jobLongitude);
      if (lat == null || lng == null) {
        throw new AppError(
          "این درخواست موقعیت محل کار ندارد؛ شروع کار برای خدمات متحرک ممکن نیست.",
          400,
        );
      }
      if (request.targetOfferingId == null || request.targetBusinessId == null) {
        throw new AppError("خدمت هدف برای شروع کار مشخص نیست.", 400);
      }
    }

    const stamp: Record<string, unknown> = { status: to };
    if (to === "IN_PROGRESS") stamp.startedAt = new Date();
    if (to === "COMPLETED") stamp.completedAt = new Date();
    if (to === "CANCELLED") {
      stamp.cancelledAt = new Date();
      stamp.cancelReason = data.cancelReason?.trim() || data.note?.trim() || null;
    }

    await this.db.instance.update(serviceRequests).set(stamp).where(eq(serviceRequests.id, requestId));
    await this.db.instance.insert(serviceJobEvents).values({
      requestId,
      quoteId: request.acceptedQuoteId,
      actorUserId: userId,
      fromStatus: from,
      toStatus: to,
      note: data.note?.trim() || null,
    });

    await this.syncLivePresenceForStatusChange(request, from, to);

    const notifyUserId = isRequester
      ? parent?.ownerUserId ??
        (
          await this.db.instance
            .select({ ownerUserId: businessProfiles.ownerUserId })
            .from(businessProfiles)
            .where(eq(businessProfiles.id, request.targetBusinessId!))
            .limit(1)
        )[0]?.ownerUserId
      : request.requesterUserId;

    if (notifyUserId) {
      await notificationServiceInstance.createForUser(notifyUserId, {
        type: "SERVICE_JOB",
        title: "وضعیت کار خدمات به‌روز شد",
        message: `درخواست «${request.title}» → ${to}`,
        actionUrl: `/services/jobs/${requestId}`,
        metadata: { requestId, status: to },
      });
    }

    return this.getByIdForUser(userId, requestId);
  }

  async adminList(query: AdminServiceRequestQuerySchemaType) {
    const { page, limit, category, status, approvalStatus, search } = query;
    const needle = search?.trim();
    const where = and(
      isNull(serviceRequests.deletedAt),
      category ? eq(serviceRequests.category, category) : undefined,
      status ? eq(serviceRequests.status, status) : undefined,
      approvalStatus ? eq(serviceRequests.approvalStatus, approvalStatus) : undefined,
      needle ? like(serviceRequests.title, `%${needle}%`) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          request: serviceRequests,
          requesterPhone: users.phone,
        })
        .from(serviceRequests)
        .leftJoin(users, eq(users.id, serviceRequests.requesterUserId))
        .where(where)
        .orderBy(desc(serviceRequests.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(serviceRequests).where(where),
    ]);

    return {
      data: await Promise.all(
        rows.map(async (row) => ({
          ...(await this.serializeRequest(row.request)),
          requesterPhone: row.requesterPhone,
        })),
      ),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async adminReview(id: number, data: AdminReviewServiceRequestSchemaType) {
    const request = await this.requireRequest(id);
    if (data.action === "APPROVE") {
      await this.db.instance
        .update(serviceRequests)
        .set({ approvalStatus: "APPROVED", status: request.status === "PENDING_ADMIN" ? "OPEN" : request.status })
        .where(eq(serviceRequests.id, id));
    } else {
      await this.db.instance
        .update(serviceRequests)
        .set({ approvalStatus: "REJECTED", status: "CANCELLED", cancelReason: data.note ?? null })
        .where(eq(serviceRequests.id, id));
    }
    return this.serializeRequest(await this.requireRequest(id));
  }

  private async notifyProvidersForRequest(requestId: number) {
    const request = await this.requireRequest(requestId);
    if (request.visibility === "DIRECT" && request.targetBusinessId) {
      const [owner] = await this.db.instance
        .select({ ownerUserId: businessProfiles.ownerUserId })
        .from(businessProfiles)
        .where(eq(businessProfiles.id, request.targetBusinessId))
        .limit(1);
      if (owner) {
        await notificationServiceInstance.createForUser(owner.ownerUserId, {
          type: "SERVICE_REQUEST",
          title: "درخواست مستقیم خدمات",
          message: request.title,
          actionUrl: `/services/jobs/${requestId}`,
          metadata: { requestId },
        });
      }
      return;
    }

    // OPEN: notify a capped set of matching providers
    const providers = await this.db.instance
      .select({
        businessId: serviceBusinessProfiles.businessId,
        ownerUserId: businessProfiles.ownerUserId,
        categories: serviceBusinessProfiles.categories,
        coverageProvinceIds: serviceBusinessProfiles.coverageProvinceIds,
        coverageNationwide: serviceBusinessProfiles.coverageNationwide,
        defaultServiceRadiusKm: serviceBusinessProfiles.defaultServiceRadiusKm,
        cityId: serviceBusinessProfiles.cityId,
        provinceId: serviceBusinessProfiles.provinceId,
        latitude: serviceBusinessProfiles.latitude,
        longitude: serviceBusinessProfiles.longitude,
      })
      .from(serviceBusinessProfiles)
      .innerJoin(businessProfiles, eq(businessProfiles.id, serviceBusinessProfiles.businessId))
      .where(
        and(
          eq(serviceBusinessProfiles.status, "ACTIVE"),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(200);

    const matched = providers.filter((p) =>
      providerMatchesOpenRequest(
        buildServiceMatchProfile(p),
        {
          category: request.category,
          provinceId: request.provinceId,
          jobLatitude: parseGeoCoord(request.jobLatitude),
          jobLongitude: parseGeoCoord(request.jobLongitude),
        },
      ),
    );

    await Promise.all(
      matched.slice(0, 40).map((p) =>
        notificationServiceInstance.createForUser(p.ownerUserId, {
          type: "SERVICE_REQUEST",
          title: "درخواست جدید خدمات در محدوده شما",
          message: request.title,
          actionUrl: `/services/jobs?tab=incoming`,
          metadata: { requestId },
        }),
      ),
    );
  }

  private async listQuotes(requestId: number) {
    const rows = await this.db.instance
      .select({
        quote: serviceQuotes,
        businessName: serviceBusinessProfiles.name,
        businessSlug: businessProfiles.slug,
        logoPath: serviceBusinessProfiles.logoPath,
      })
      .from(serviceQuotes)
      .innerJoin(businessProfiles, eq(businessProfiles.id, serviceQuotes.businessId))
      .innerJoin(serviceBusinessProfiles, eq(serviceBusinessProfiles.businessId, serviceQuotes.businessId))
      .where(and(eq(serviceQuotes.requestId, requestId), isNull(serviceQuotes.deletedAt)))
      .orderBy(desc(serviceQuotes.createdAt));

    return Promise.all(
      rows.map(async (row) => ({
        ...(await this.serializeQuote(row.quote)),
        business: {
          id: row.quote.businessId,
          name: row.businessName,
          slug: row.businessSlug,
          logoUrl: toPublicMediaUrl(row.logoPath),
        },
      })),
    );
  }

  private async getQuote(id: number) {
    const [row] = await this.db.instance.select().from(serviceQuotes).where(eq(serviceQuotes.id, id)).limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return this.serializeQuote(row);
  }

  private async requireRequest(id: number) {
    const [row] = await this.db.instance
      .select()
      .from(serviceRequests)
      .where(and(eq(serviceRequests.id, id), isNull(serviceRequests.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async requireOwnedQuote(businessId: number, quoteId: number) {
    const [row] = await this.db.instance
      .select()
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.id, quoteId),
          eq(serviceQuotes.businessId, businessId),
          isNull(serviceQuotes.deletedAt),
        ),
      )
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async replaceRequestMedia(requestId: number, mediaPaths: string[]) {
    const paths = normalizeMediaPaths(mediaPaths);
    await this.db.instance.delete(serviceRequestMedia).where(eq(serviceRequestMedia.requestId, requestId));
    if (!paths.length) return;
    await this.db.instance.insert(serviceRequestMedia).values(
      paths.map((filePath, sortOrder) => ({
        requestId,
        filePath,
        mediaKind: "IMAGE" as const,
        sortOrder,
      })),
    );
  }

  private async replaceQuoteMedia(quoteId: number, mediaPaths: string[]) {
    const paths = normalizeMediaPaths(mediaPaths);
    await this.db.instance.delete(serviceQuoteMedia).where(eq(serviceQuoteMedia.quoteId, quoteId));
    if (!paths.length) return;
    await this.db.instance.insert(serviceQuoteMedia).values(
      paths.map((filePath, sortOrder) => ({
        quoteId,
        filePath,
        mediaKind: "IMAGE" as const,
        sortOrder,
      })),
    );
  }

  private async serializeRequest(row: RequestRow) {
    const labels = await locationServiceInstance.getLabelsByCityIds(
      this.db.instance,
      row.cityId != null ? [row.cityId] : [],
    );
    const location = row.cityId != null ? labels.get(row.cityId) : undefined;
    const mediaRows = await this.db.instance
      .select()
      .from(serviceRequestMedia)
      .where(and(eq(serviceRequestMedia.requestId, row.id), isNull(serviceRequestMedia.deletedAt)));

    return {
      id: row.id,
      publicId: row.publicId,
      requesterUserId: row.requesterUserId,
      category: row.category,
      visibility: row.visibility,
      targetBusinessId: row.targetBusinessId,
      targetOfferingId: row.targetOfferingId,
      title: row.title,
      description: row.description,
      provinceId: row.provinceId,
      cityId: row.cityId,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      locationLabel: location?.label ?? null,
      jobLatitude: row.jobLatitude,
      jobLongitude: row.jobLongitude,
      jobAddress: row.jobAddress,
      windowFrom: row.windowFrom,
      windowTo: row.windowTo,
      areaHectare: row.areaHectare,
      estimatedDurationHours: row.estimatedDurationHours,
      preferredPricingBasis: row.preferredPricingBasis,
      budgetAmount: row.budgetAmount,
      specialtyJson: parseSpecialtyJson(row.specialtyJson),
      status: row.status,
      approvalStatus: row.approvalStatus,
      acceptedQuoteId: row.acceptedQuoteId,
      deadlineAt: row.deadlineAt,
      expiresAt: row.expiresAt,
      startedAt: row.startedAt,
      completedAt: row.completedAt,
      cancelledAt: row.cancelledAt,
      cancelReason: row.cancelReason,
      quoteCount: row.quoteCount,
      requesterUnread: row.requesterUnread,
      providerUnread: row.providerUnread,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      media: mediaRows.map((m) => {
        const path = toStoredPublicPath(m.filePath);
        return { id: m.id, path, url: toPublicMediaUrl(path), mediaKind: m.mediaKind };
      }),
    };
  }

  private async serializeQuote(row: typeof serviceQuotes.$inferSelect) {
    const mediaRows = await this.db.instance
      .select()
      .from(serviceQuoteMedia)
      .where(and(eq(serviceQuoteMedia.quoteId, row.id), isNull(serviceQuoteMedia.deletedAt)));
    return {
      id: row.id,
      requestId: row.requestId,
      businessId: row.businessId,
      offeringId: row.offeringId,
      price: row.price,
      pricingBasis: row.pricingBasis,
      currency: row.currency,
      proposedWindowFrom: row.proposedWindowFrom,
      proposedWindowTo: row.proposedWindowTo,
      includesOperator: row.includesOperator,
      message: row.message,
      specialtyJson: parseSpecialtyJson(row.specialtyJson),
      status: row.status,
      acceptedAt: row.acceptedAt,
      rejectedAt: row.rejectedAt,
      withdrawnAt: row.withdrawnAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      media: mediaRows.map((m) => {
        const path = toStoredPublicPath(m.filePath);
        return { id: m.id, path, url: toPublicMediaUrl(path), mediaKind: m.mediaKind };
      }),
    };
  }

  private async syncLivePresenceForStatusChange(
    request: RequestRow,
    from: string,
    to: string,
  ) {
    const config = getServiceCategoryConfig(request.category);
    if (config.locationPolicy !== "LIVE" || !config.supportsLivePresence) return;
    if (request.targetOfferingId == null || request.targetBusinessId == null) return;

    const lat = parseGeoCoord(request.jobLatitude);
    const lng = parseGeoCoord(request.jobLongitude);

    if (from === "ACCEPTED" && to === "IN_PROGRESS") {
      const lat = parseGeoCoord(request.jobLatitude)!;
      const lng = parseGeoCoord(request.jobLongitude)!;
      await servicePresenceServiceInstance.applyJobDrivenPresence({
        offeringId: request.targetOfferingId,
        businessId: request.targetBusinessId,
        category: request.category,
        latitude: lat,
        longitude: lng,
        status: "BUSY",
        autoEnableSharing: true,
      });
      return;
    }

    if (from === "IN_PROGRESS" && to === "COMPLETED") {
      if (lat == null || lng == null) return;
      await servicePresenceServiceInstance.applyJobDrivenPresence({
        offeringId: request.targetOfferingId,
        businessId: request.targetBusinessId,
        category: request.category,
        latitude: lat,
        longitude: lng,
        status: "AVAILABLE",
      });
      return;
    }

    if (to === "CANCELLED" && (from === "ACCEPTED" || from === "IN_PROGRESS")) {
      if (lat == null || lng == null) {
        await this.db.instance
          .update(servicePresence)
          .set({ status: "OFFLINE", source: "MANUAL", updatedAt: new Date() })
          .where(eq(servicePresence.offeringId, request.targetOfferingId));
        return;
      }
      await servicePresenceServiceInstance.applyJobDrivenPresence({
        offeringId: request.targetOfferingId,
        businessId: request.targetBusinessId,
        category: request.category,
        latitude: lat,
        longitude: lng,
        status: "OFFLINE",
      });
    }
  }
}

export const serviceRequestServiceInstance = new ServiceRequestService(dbServiceInstance);
