import { and, count, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { randomUUID } from "crypto";

import {
  serviceJobEvents,
  serviceOfferings,
  servicePresence,
  serviceProfiles,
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
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";
import {
  assertServiceProviderVerifiedForMarketplace,
  isServiceProviderVerified,
} from "@modules/business/trust-access.utils";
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
  normalizeServiceCancelReason,
  parseSpecialtyJson,
  isLegacyIsoDelayNote,
  readRescheduleProposal,
  resolveServiceRequestCancel,
  SERVICE_CANCEL_REASON_MIN_LENGTH,
  toPublicMediaUrl,
} from "@modules/service-providers/service.utils";
import { parseCoord as parseGeoCoord } from "@modules/service-providers/service-geo.utils";
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";
import { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";
import { servicePresenceServiceInstance } from "@modules/service-providers/service-presence.service";
import { serviceCalendarServiceInstance } from "@modules/service-providers/service-calendar.service";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";

type RequestRow = typeof serviceRequests.$inferSelect;

/** Targeted request = sent to one provider; otherwise broadcast to matching providers. */
const isTargetedRequest = (row: Pick<RequestRow, "targetServiceProfileId">) =>
  row.targetServiceProfileId != null;

const kindFromTarget = (
  targetServiceProfileId: number | null,
): "OPEN_REQUEST" | "DIRECT_INQUIRY" =>
  targetServiceProfileId != null ? "DIRECT_INQUIRY" : "OPEN_REQUEST";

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

    let targetServiceProfileId = data.targetServiceProfileId ?? null;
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
      targetServiceProfileId = offering.serviceProfileId;
    }

    if (targetServiceProfileId != null) {
      const targetProfile =
        await serviceProfileServiceInstance.requireActiveById(targetServiceProfileId);
      const targetCategories = parseStringArray(targetProfile.categories);
      if (!targetCategories.includes(data.category)) {
        throw new AppError(
          "دسته درخواست با ارائه‌دهنده انتخاب‌شده هم‌خوان نیست.",
          400,
        );
      }
      // Phase 1: preferred window is a suggestion only — do not gate on provider calendar.
      // Phase 2 extension: optional paid request boost (wallet + platform-settings promo), still no calendar hold.
    }

    const kind = kindFromTarget(targetServiceProfileId);
    const publicId = randomUUID();
    // Phase 2 extension: optional paid visibility boost before insert
    // (platform-settings + wallet), ranking in provider inbox — free path remains default.
    const [inserted] = await this.db.instance
      .insert(serviceRequests)
      .values({
        publicId,
        requesterUserId: userId,
        category: data.category,
        kind,
        targetServiceProfileId,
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
        windowFlexible: data.windowFlexible ?? true,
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
    const { page, limit, category, status, kind, role } = query;

    if (role === "provider") {
      const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
      const providerVerified = isServiceProviderVerified(profile.trustLevel);
      const where = and(
        isNull(serviceRequests.deletedAt),
        isNull(serviceRequests.providerDeletedAt),
        category ? eq(serviceRequests.category, category) : undefined,
        status ? eq(serviceRequests.status, status) : undefined,
        kind ? eq(serviceRequests.kind, kind) : undefined,
        or(
          eq(serviceRequests.targetServiceProfileId, profile.id),
          eq(serviceRequests.acceptedServiceProfileId, profile.id),
          and(
            isNull(serviceRequests.targetServiceProfileId),
            inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
          ),
          sql`EXISTS (
            SELECT 1 FROM service_quotes q
            WHERE q.request_id = ${serviceRequests.id}
              AND q.service_profile_id = ${profile.id}
              AND q.status = 'PENDING'
              AND q.deleted_at IS NULL
          )`,
        ),
      );

      const fetchLimit = Math.min(200, Math.max(limit * 4, 80));
      const [rows, [{ total }]] = await Promise.all([
        this.db.instance
          .select()
          .from(serviceRequests)
          .where(where)
          .orderBy(desc(serviceRequests.createdAt))
          .limit(fetchLimit)
          .offset(page * limit),
        this.db.instance.select({ total: count() }).from(serviceRequests).where(where),
      ]);

      // Filter OPEN inbox to coverage matches in memory (keeps SQL simpler / portable).
      // Fetch a wider page first so unmatched OPEN rows don't starve coverage hits.
      const matchProfile = buildServiceMatchProfile({
        serviceProfileId: profile.id,
        categories: profile.categories,
        coverageProvinceIds: profile.coverageProvinceIds,
        coverageNationwide: profile.coverageNationwide,
        defaultServiceRadiusKm: profile.defaultServiceRadiusKm,
        cityId: profile.cityId,
        provinceId: profile.provinceId,
        latitude: profile.latitude,
        longitude: profile.longitude,
      });

      const requestIds = rows.map((row) => row.id);
      const pendingMine =
        requestIds.length === 0
          ? []
          : await this.db.instance
              .select({ requestId: serviceQuotes.requestId })
              .from(serviceQuotes)
              .where(
                and(
                  eq(serviceQuotes.serviceProfileId, profile.id),
                  eq(serviceQuotes.status, "PENDING"),
                  isNull(serviceQuotes.deletedAt),
                  inArray(serviceQuotes.requestId, requestIds),
                ),
              );
      const pendingMineIds = new Set(pendingMine.map((row) => row.requestId));

      const filtered = rows.filter((row) => {
        if (row.targetServiceProfileId === profile.id) return true;
        if (row.acceptedServiceProfileId === profile.id) return true;
        if (pendingMineIds.has(row.id)) return true;
        if (!providerVerified && !isTargetedRequest(row) && ["OPEN", "QUOTED"].includes(row.status)) {
          return false;
        }
        if (!isTargetedRequest(row) && ["OPEN", "QUOTED"].includes(row.status)) {
          return providerMatchesOpenRequest(matchProfile, {
            category: row.category,
            provinceId: row.provinceId,
            cityId: row.cityId,
            jobLatitude: parseGeoCoord(row.jobLatitude),
            jobLongitude: parseGeoCoord(row.jobLongitude),
          });
        }
        return false;
      });

      return {
        data: await Promise.all(filtered.slice(0, limit).map((row) => this.serializeRequest(row))),
        pagination: buildPagePagination(page, limit, total),
        requiresVerification: !providerVerified,
      };
    }

    const where = and(
      eq(serviceRequests.requesterUserId, userId),
      isNull(serviceRequests.deletedAt),
      isNull(serviceRequests.requesterDeletedAt),
      category ? eq(serviceRequests.category, category) : undefined,
      status ? eq(serviceRequests.status, status) : undefined,
      kind ? eq(serviceRequests.kind, kind) : undefined,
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
    const owned = await serviceProfileServiceInstance.findByOwner(userId);
    let isProvider = false;
    if (!isRequester && owned) {
      const [quote] = await this.db.instance
        .select({ id: serviceQuotes.id })
        .from(serviceQuotes)
        .where(
          and(
            eq(serviceQuotes.requestId, id),
            eq(serviceQuotes.serviceProfileId, owned.id),
            isNull(serviceQuotes.deletedAt),
          ),
        )
        .limit(1);
      isProvider =
        row.targetServiceProfileId === owned.id ||
        row.acceptedServiceProfileId === owned.id ||
        Boolean(quote);
    }
    if (!isRequester && !isProvider) {
      // Untargeted requests are visible to matching providers
      try {
        const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
        const matchProfile = buildServiceMatchProfile({
          serviceProfileId: profile.id,
          categories: profile.categories,
          coverageProvinceIds: profile.coverageProvinceIds,
          coverageNationwide: profile.coverageNationwide,
          defaultServiceRadiusKm: profile.defaultServiceRadiusKm,
          cityId: profile.cityId,
          provinceId: profile.provinceId,
          latitude: profile.latitude,
          longitude: profile.longitude,
        });
        if (
          !isTargetedRequest(row) &&
          ["OPEN", "QUOTED"].includes(row.status)
        ) {
          if (!isServiceProviderVerified(profile.trustLevel)) {
            throw new AppError(...ErrorDefinitions.Resource.NotFound);
          }
          if (
            providerMatchesOpenRequest(matchProfile, {
              category: row.category,
              provinceId: row.provinceId,
              cityId: row.cityId,
              jobLatitude: parseGeoCoord(row.jobLatitude),
              jobLongitude: parseGeoCoord(row.jobLongitude),
            })
          ) {
            isProvider = true;
          }
        }
      } catch {
        /* not a provider */
      }
    }
    if (!isRequester && !isProvider) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const quotes = await this.listQuotes(id);
    const base = await this.serializeRequest(row);
    let conversationPublicId: string | null = null;
    if (["ACCEPTED", "DELAYED", "IN_PROGRESS", "COMPLETED"].includes(row.status)) {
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

    const cancelDecision = resolveServiceRequestCancel(row.status, {
      isRequester,
      isAcceptedProvider: owned != null && row.acceptedServiceProfileId === owned.id,
      isTargetedProvider: owned != null && row.targetServiceProfileId === owned.id,
    });

    return {
      ...base,
      quotes,
      conversationPublicId,
      canCancel: cancelDecision.allowed,
      cancelBlockedReason: cancelDecision.reason,
      cancelReasonRequired: cancelDecision.requiresReason,
    };
  }

  async createQuote(userId: number, requestId: number, data: CreateServiceQuoteSchemaType, mediaPaths: string[]) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const request = await this.requireRequest(requestId);
    if (!["OPEN", "QUOTED"].includes(request.status)) {
      throw new AppError("امکان ثبت پیشنهاد برای این درخواست وجود ندارد.", 409);
    }
    if (isTargetedRequest(request) && request.targetServiceProfileId !== profile.id) {
      throw new AppError("این درخواست متعلق به شما نیست.", 403);
    }
    if (!isTargetedRequest(request)) {
      assertServiceProviderVerifiedForMarketplace(profile.trustLevel);
    }

    const categories = parseStringArray(profile.categories);
    if (!categories.includes(request.category)) {
      throw new AppError("دسته این درخواست در پروفایل شما فعال نیست.", 403);
    }

    if (data.offeringId != null) {
      const offering = await serviceOfferingServiceInstance.requireOwnedOffering(profile.id, data.offeringId);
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
          eq(serviceQuotes.serviceProfileId, profile.id),
          eq(serviceQuotes.status, "PENDING"),
          isNull(serviceQuotes.deletedAt),
        ),
      )
      .limit(1);
    if (existing) throw new AppError("پیشنهاد باز برای این درخواست دارید.", 409);

    // Bid stores a suggested window only — calendar soft-schedule happens on accept (Phase 1).
    // Phase 3 extension: unpaid HOLD with expiry when بیعانه/reserve is required.
    const hasWindow =
      data.proposedWindowFrom != null && data.proposedWindowTo != null;
    if (hasWindow) {
      await serviceCalendarServiceInstance.assertWindowNotBusy(
        profile.id,
        data.proposedWindowFrom!,
        data.proposedWindowTo!,
      );
    }

    const [inserted] = await this.db.instance
      .insert(serviceQuotes)
      .values({
        requestId,
        serviceProfileId: profile.id,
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
      message: `${profile.name}: پیشنهاد قیمت ثبت شد.`,
      actionUrl: `/services/jobs/${requestId}`,
      metadata: { requestId, quoteId: inserted.id },
    });

    return this.getQuote(inserted.id);
  }

  async updateQuote(userId: number, quoteId: number, data: UpdateServiceQuoteSchemaType) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const quote = await this.requireOwnedQuote(profile.id, quoteId);
    if (quote.status !== "PENDING") throw new AppError("فقط پیشنهاد در انتظار قابل ویرایش است.", 409);

    const nextFrom = data.proposedWindowFrom !== undefined ? data.proposedWindowFrom : quote.proposedWindowFrom;
    const nextTo = data.proposedWindowTo !== undefined ? data.proposedWindowTo : quote.proposedWindowTo;
    const windowChanging =
      data.proposedWindowFrom !== undefined || data.proposedWindowTo !== undefined;

    if (windowChanging) {
      // Allow clearing both ends (LAB flexible) or setting a full window.
      if ((nextFrom == null) !== (nextTo == null)) {
        throw new AppError("شروع و پایان بازه پیشنهادی باید با هم باشند.", 400);
      }
      await serviceCalendarServiceInstance.releaseHoldForQuote(quoteId);
      if (nextFrom != null && nextTo != null) {
        await serviceCalendarServiceInstance.assertWindowNotBusy(
          profile.id,
          nextFrom,
          nextTo,
        );
      }
      await this.db.instance
        .update(serviceQuotes)
        .set({
          proposedWindowFrom: nextFrom,
          proposedWindowTo: nextTo,
          availabilitySlotId: null,
        })
        .where(eq(serviceQuotes.id, quoteId));
    }

    const payload: Record<string, unknown> = {};
    if (data.price !== undefined) payload.price = toDecimalString(data.price);
    if (data.pricingBasis !== undefined) payload.pricingBasis = data.pricingBasis;
    if (data.currency !== undefined) payload.currency = data.currency;
    if (data.includesOperator !== undefined) payload.includesOperator = data.includesOperator;
    if (data.message !== undefined) payload.message = data.message?.trim() || null;
    if (data.specialtyJson !== undefined) payload.specialtyJson = data.specialtyJson;
    if (data.offeringId !== undefined) {
      if (data.offeringId != null) {
        await serviceOfferingServiceInstance.requireOwnedOffering(profile.id, data.offeringId);
      }
      payload.offeringId = data.offeringId;
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(serviceQuotes).set(payload).where(eq(serviceQuotes.id, quoteId));
    }
    return this.getQuote(quoteId);
  }

  async withdrawQuote(userId: number, quoteId: number) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    const quote = await this.requireOwnedQuote(profile.id, quoteId);
    if (quote.status !== "PENDING") throw new AppError("فقط پیشنهاد در انتظار قابل انصراف است.", 409);
    await serviceCalendarServiceInstance.releaseHoldForQuote(quoteId);
    await this.db.instance
      .update(serviceQuotes)
      .set({ status: "WITHDRAWN", withdrawnAt: new Date(), availabilitySlotId: null })
      .where(eq(serviceQuotes.id, quoteId));
    await this.syncRequestQuoteAggregate(quote.requestId);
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

    const losingQuotes = await this.db.instance
      .select({ id: serviceQuotes.id })
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.requestId, requestId),
          eq(serviceQuotes.status, "PENDING"),
          sql`${serviceQuotes.id} <> ${quoteId}`,
          isNull(serviceQuotes.deletedAt),
        ),
      );

    // Phase 1: soft schedule on provider calendar (برنامه‌ریزی‌شده — not paid رزرو).
    // Phase 3 extension: gate on wallet بیعانه / accept-fee like SupplyContractService
    // before calling bookHeldSlotForAccept (or a future reserveHold helper).
    const bookedSlotId = await serviceCalendarServiceInstance.bookHeldSlotForAccept({
      serviceProfileId: quote.serviceProfileId,
      quoteId: quote.id,
      requestId,
      from: quote.proposedWindowFrom,
      to: quote.proposedWindowTo,
      availabilitySlotId: quote.availabilitySlotId,
    });

    try {
      await this.db.instance.transaction(async (tx) => {
        await tx
          .update(serviceQuotes)
          .set({ status: "ACCEPTED", acceptedAt: new Date(), availabilitySlotId: bookedSlotId })
          .where(eq(serviceQuotes.id, quoteId));
        await tx
          .update(serviceQuotes)
          .set({ status: "REJECTED", rejectedAt: new Date(), availabilitySlotId: null })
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
            acceptedQuoteId: quote.id,
            acceptedServiceProfileId: quote.serviceProfileId,
            targetServiceProfileId: quote.serviceProfileId,
            targetOfferingId: quote.offeringId,
            bookedSlotId,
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
          metadata: { bookedSlotId },
        });
      });
    } catch (error) {
      await serviceCalendarServiceInstance.releaseBookedForRequest(requestId);
      throw error;
    }

    for (const losing of losingQuotes) {
      await serviceCalendarServiceInstance.releaseHoldForQuote(losing.id);
    }

    const [owner] = await this.db.instance
      .select({ ownerUserId: serviceProfiles.ownerUserId, name: serviceProfiles.name })
      .from(serviceProfiles)
      .where(eq(serviceProfiles.id, quote.serviceProfileId))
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
    await serviceCalendarServiceInstance.releaseHoldForQuote(quoteId);
    await this.db.instance
      .update(serviceQuotes)
      .set({ status: "REJECTED", rejectedAt: new Date(), availabilitySlotId: null })
      .where(eq(serviceQuotes.id, quoteId));
    await this.syncRequestQuoteAggregate(requestId);
    return this.getByIdForUser(userId, requestId);
  }

  async patchStatus(userId: number, requestId: number, data: PatchServiceRequestStatusSchemaType) {
    const request = await this.requireRequest(requestId);
    const ownedProfile = await serviceProfileServiceInstance.findByOwner(userId);
    const isRequester = request.requesterUserId === userId;
    const isAcceptedProvider =
      ownedProfile != null && request.acceptedServiceProfileId === ownedProfile.id;
    const isTargetedProvider =
      ownedProfile != null && request.targetServiceProfileId === ownedProfile.id;
    const isProvider = isAcceptedProvider || isTargetedProvider;
    if (!isRequester && !isProvider) throw new AppError(...ErrorDefinitions.Http.Forbidden);

    const from = request.status;
    const to = data.status;

    if (to === "CANCELLED") {
      const cancel = resolveServiceRequestCancel(from, {
        isRequester,
        isAcceptedProvider,
        isTargetedProvider,
      });
      if (!cancel.allowed) {
        throw new AppError(cancel.reason ?? "این درخواست قابل لغو نیست.", 409);
      }
      const reasonText = normalizeServiceCancelReason(data.cancelReason, data.note);
      if (cancel.requiresReason) {
        if (!reasonText || reasonText.length < SERVICE_CANCEL_REASON_MIN_LENGTH) {
          throw new AppError(
            `پس از پذیرش کار، دلیل لغو الزامی است (حداقل ${SERVICE_CANCEL_REASON_MIN_LENGTH} نویسه).`,
            400,
          );
        }
      }
    }

    const allowed =
      (from === "ACCEPTED" && to === "IN_PROGRESS" && isAcceptedProvider) ||
      (from === "IN_PROGRESS" && to === "COMPLETED" && (isAcceptedProvider || isRequester)) ||
      to === "CANCELLED";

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
      const providerProfileId = request.acceptedServiceProfileId ?? request.targetServiceProfileId;
      if (providerProfileId == null) {
        throw new AppError("ارائه‌دهنده برای شروع کار مشخص نیست.", 400);
      }
    }

    const cancelReasonText =
      to === "CANCELLED" ? normalizeServiceCancelReason(data.cancelReason, data.note) : null;
    const cancelledBy =
      to === "CANCELLED" ? (isRequester ? ("REQUESTER" as const) : ("PROVIDER" as const)) : null;

    const stamp: Record<string, unknown> = { status: to };
    if (to === "IN_PROGRESS") stamp.startedAt = new Date();
    if (to === "COMPLETED") stamp.completedAt = new Date();
    if (to === "CANCELLED") {
      stamp.cancelledAt = new Date();
      stamp.cancelReason = cancelReasonText;
      stamp.cancelledBy = cancelledBy;
    }

    await this.db.instance.update(serviceRequests).set(stamp).where(eq(serviceRequests.id, requestId));
    await this.db.instance.insert(serviceJobEvents).values({
      requestId,
      quoteId: request.acceptedQuoteId,
      actorUserId: userId,
      fromStatus: from,
      toStatus: to,
      note:
        to === "CANCELLED"
          ? cancelReasonText
          : data.note?.trim() || null,
    });

    if (to === "CANCELLED" && ["OPEN", "QUOTED"].includes(from)) {
      await this.releasePendingQuotesForRequest(requestId);
    }

    if (
      (to === "CANCELLED" && ["ACCEPTED", "DELAYED"].includes(from)) ||
      to === "COMPLETED"
    ) {
      await serviceCalendarServiceInstance.releaseBookedForRequest(requestId);
      await this.db.instance
        .update(serviceRequests)
        .set({ bookedSlotId: null })
        .where(eq(serviceRequests.id, requestId));
    }

    await this.syncLivePresenceForStatusChange(request, from, to);

    const providerProfileIdForNotify =
      request.acceptedServiceProfileId ?? request.targetServiceProfileId;
    let notifyUserId: number | undefined;
    if (isRequester) {
      if (providerProfileIdForNotify != null) {
        notifyUserId = (
          await this.db.instance
            .select({ ownerUserId: serviceProfiles.ownerUserId })
            .from(serviceProfiles)
            .where(eq(serviceProfiles.id, providerProfileIdForNotify))
            .limit(1)
        )[0]?.ownerUserId;
      }
    } else {
      notifyUserId = request.requesterUserId;
    }

    if (notifyUserId) {
      const cancelNotify =
        to === "CANCELLED"
          ? {
              title: isRequester
                ? "درخواست خدمت توسط کشاورز لغو شد"
                : "کار توسط ارائه‌دهنده لغو شد",
              message: cancelReasonText
                ? `«${request.title}» لغو شد: ${cancelReasonText}`
                : `درخواست «${request.title}» لغو شد.`,
            }
          : {
              title: "وضعیت کار خدمات به‌روز شد",
              message: `درخواست «${request.title}» → ${to}`,
            };

      await notificationServiceInstance.createForUser(notifyUserId, {
        type: "SERVICE_JOB",
        title: cancelNotify.title,
        message: cancelNotify.message,
        actionUrl: `/services/jobs/${requestId}`,
        metadata: {
          requestId,
          status: to,
          cancelledBy: cancelledBy ?? undefined,
          cancelReason: cancelReasonText ?? undefined,
        },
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
      await this.releasePendingQuotesForRequest(id);
      await serviceCalendarServiceInstance.releaseBookedForRequest(id);
    }
    return this.serializeRequest(await this.requireRequest(id));
  }

  private async notifyProvidersForRequest(requestId: number) {
    const request = await this.requireRequest(requestId);
    if (isTargetedRequest(request) && request.targetServiceProfileId) {
      const [owner] = await this.db.instance
        .select({ ownerUserId: serviceProfiles.ownerUserId })
        .from(serviceProfiles)
        .where(eq(serviceProfiles.id, request.targetServiceProfileId))
        .limit(1);
      if (owner) {
        await notificationServiceInstance.createForUser(owner.ownerUserId, {
          type: "SERVICE_REQUEST",
          title: "درخواست جدید خدمات",
          message: request.title,
          actionUrl: `/services/jobs/${requestId}`,
          metadata: { requestId },
        });
      }
      return;
    }

    // Untargeted: notify a capped set of matching providers
    const providers = await this.db.instance
      .select({
        serviceProfileId: serviceProfiles.id,
        ownerUserId: serviceProfiles.ownerUserId,
        categories: serviceProfiles.categories,
        coverageProvinceIds: serviceProfiles.coverageProvinceIds,
        coverageNationwide: serviceProfiles.coverageNationwide,
        defaultServiceRadiusKm: serviceProfiles.defaultServiceRadiusKm,
        cityId: serviceProfiles.cityId,
        provinceId: serviceProfiles.provinceId,
        latitude: serviceProfiles.latitude,
        longitude: serviceProfiles.longitude,
      })
      .from(serviceProfiles)
      .where(and(eq(serviceProfiles.status, "ACTIVE"), isNull(serviceProfiles.deletedAt)))
      .limit(200);

    const matched = providers.filter((p) =>
      providerMatchesOpenRequest(buildServiceMatchProfile(p), {
        category: request.category,
        provinceId: request.provinceId,
        cityId: request.cityId,
        jobLatitude: parseGeoCoord(request.jobLatitude),
        jobLongitude: parseGeoCoord(request.jobLongitude),
      }),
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
        profileName: serviceProfiles.name,
        profileSlug: serviceProfiles.slug,
        logoPath: serviceProfiles.logoPath,
      })
      .from(serviceQuotes)
      .innerJoin(serviceProfiles, eq(serviceProfiles.id, serviceQuotes.serviceProfileId))
      .where(and(eq(serviceQuotes.requestId, requestId), isNull(serviceQuotes.deletedAt)))
      .orderBy(desc(serviceQuotes.createdAt));

    return Promise.all(
      rows.map(async (row) => ({
        ...(await this.serializeQuote(row.quote)),
        business: {
          id: row.quote.serviceProfileId,
          name: row.profileName,
          slug: row.profileSlug,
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

  private async requireOwnedQuote(serviceProfileId: number, quoteId: number) {
    const [row] = await this.db.instance
      .select()
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.id, quoteId),
          eq(serviceQuotes.serviceProfileId, serviceProfileId),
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

    const proposal = readRescheduleProposal(row.specialtyJson, row.delayNote);

    return {
      id: row.id,
      publicId: row.publicId,
      requesterUserId: row.requesterUserId,
      category: row.category,
      kind: kindFromTarget(row.targetServiceProfileId),
      /** @deprecated Prefer targetServiceProfileId. OPEN = broadcast · DIRECT = targeted */
      visibility: isTargetedRequest(row) ? ("DIRECT" as const) : ("OPEN" as const),
      targetServiceProfileId: row.targetServiceProfileId,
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
      windowFlexible: row.windowFlexible,
      areaHectare: row.areaHectare,
      estimatedDurationHours: row.estimatedDurationHours,
      preferredPricingBasis: row.preferredPricingBasis,
      budgetAmount: row.budgetAmount,
      specialtyJson: parseSpecialtyJson(row.specialtyJson),
      status: row.status,
      approvalStatus: row.approvalStatus,
      acceptedQuoteId: row.acceptedQuoteId,
      acceptedServiceProfileId: row.acceptedServiceProfileId,
      bookedSlotId: row.bookedSlotId,
      deadlineAt: row.deadlineAt,
      expiresAt: row.expiresAt,
      startedAt: row.startedAt,
      completedAt: row.completedAt,
      cancelledAt: row.cancelledAt,
      cancelReason: row.cancelReason,
      cancelledBy: row.cancelledBy ?? null,
      delayedAt: row.delayedAt,
      delayNote: isLegacyIsoDelayNote(row.delayNote) ? null : row.delayNote,
      proposedRescheduleFrom: proposal?.from ?? null,
      proposedRescheduleTo: proposal?.to ?? null,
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
      serviceProfileId: row.serviceProfileId,
      /** @deprecated Alias of serviceProfileId for older clients */
      businessId: row.serviceProfileId,
      offeringId: row.offeringId,
      price: row.price,
      pricingBasis: row.pricingBasis,
      currency: row.currency,
      proposedWindowFrom: row.proposedWindowFrom,
      proposedWindowTo: row.proposedWindowTo,
      availabilitySlotId: row.availabilitySlotId,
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

    const serviceProfileId = request.acceptedServiceProfileId ?? request.targetServiceProfileId;
    if (serviceProfileId == null) return;

    const lat = parseGeoCoord(request.jobLatitude);
    const lng = parseGeoCoord(request.jobLongitude);

    if (from === "ACCEPTED" && to === "IN_PROGRESS") {
      const jobLat = parseGeoCoord(request.jobLatitude)!;
      const jobLng = parseGeoCoord(request.jobLongitude)!;
      await servicePresenceServiceInstance.applyJobDrivenPresence({
        serviceProfileId,
        category: request.category,
        latitude: jobLat,
        longitude: jobLng,
        status: "BUSY",
        autoEnableSharing: true,
        activeRequestId: request.id,
      });
      return;
    }

    if (from === "IN_PROGRESS" && to === "COMPLETED") {
      if (lat == null || lng == null) return;
      await servicePresenceServiceInstance.applyJobDrivenPresence({
        serviceProfileId,
        category: request.category,
        latitude: lat,
        longitude: lng,
        status: "AVAILABLE",
        activeRequestId: null,
      });
      return;
    }

    if (to === "CANCELLED" && (from === "IN_PROGRESS" || from === "DELAYED")) {
      if (lat == null || lng == null) {
        await this.db.instance
          .update(servicePresence)
          .set({
            status: "OFFLINE",
            source: "MANUAL",
            updatedAt: new Date(),
            activeRequestId: null,
          })
          .where(eq(servicePresence.serviceProfileId, serviceProfileId));
        return;
      }
      await servicePresenceServiceInstance.applyJobDrivenPresence({
        serviceProfileId,
        category: request.category,
        latitude: lat,
        longitude: lng,
        status: "OFFLINE",
        activeRequestId: null,
      });
      return;
    }

    // Pre-start cancel: never snapped BUSY — clear job link only, stay hireable.
    if (to === "CANCELLED" && from === "ACCEPTED") {
      await this.db.instance
        .update(servicePresence)
        .set({ activeRequestId: null, updatedAt: new Date() })
        .where(eq(servicePresence.serviceProfileId, serviceProfileId));
    }
  }

  private async releasePendingQuotesForRequest(requestId: number) {
    const pending = await this.db.instance
      .select({ id: serviceQuotes.id })
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.requestId, requestId),
          eq(serviceQuotes.status, "PENDING"),
          isNull(serviceQuotes.deletedAt),
        ),
      );
    for (const quote of pending) {
      await serviceCalendarServiceInstance.releaseHoldForQuote(quote.id);
    }
    if (pending.length > 0) {
      await this.db.instance
        .update(serviceQuotes)
        .set({ status: "WITHDRAWN", withdrawnAt: new Date(), availabilitySlotId: null })
        .where(
          and(
            eq(serviceQuotes.requestId, requestId),
            eq(serviceQuotes.status, "PENDING"),
            isNull(serviceQuotes.deletedAt),
          ),
        );
    }
    await this.syncRequestQuoteAggregate(requestId);
  }

  private async syncRequestQuoteAggregate(requestId: number) {
    const [request] = await this.db.instance
      .select({ id: serviceRequests.id, status: serviceRequests.status })
      .from(serviceRequests)
      .where(and(eq(serviceRequests.id, requestId), isNull(serviceRequests.deletedAt)))
      .limit(1);
    if (!request) return;
    if (!["OPEN", "QUOTED"].includes(request.status)) return;

    const [{ pending = 0 } = {}] = await this.db.instance
      .select({ pending: count() })
      .from(serviceQuotes)
      .where(
        and(
          eq(serviceQuotes.requestId, requestId),
          eq(serviceQuotes.status, "PENDING"),
          isNull(serviceQuotes.deletedAt),
        ),
      );

    await this.db.instance
      .update(serviceRequests)
      .set({
        quoteCount: Number(pending) || 0,
        status: Number(pending) > 0 ? "QUOTED" : "OPEN",
      })
      .where(eq(serviceRequests.id, requestId));
  }
}

export const serviceRequestServiceInstance = new ServiceRequestService(dbServiceInstance);
