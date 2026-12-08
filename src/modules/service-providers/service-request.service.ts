import { and, count, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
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
import { ErrorDefinitions, Errors, createError, parseStringArray, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { persianLike } from "@/common/utils/persian-search.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { requestAlertSmsServiceInstance } from "@modules/request-alert-sms/request-alert-sms.service";
import { conversationServiceInstance } from "@modules/conversation";
import { unlockRequestsFromApprovedApplication } from "@modules/business/national-id-uniqueness.utils";
import { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";
import { SERVICE_TRUST_LEVEL } from "@modules/service-providers/service-trust.constants";
import {
  assertServiceProviderVerifiedForMarketplace,
  isServiceProviderVerified,
  SERVICE_TARGET_NOT_VERIFIED_MESSAGE,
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
  canRepostServiceRequest,
  isServiceRequestPastDeadline,
  resolveServiceRequestShowDeadline,
  SERVICE_CANCEL_REASON_MIN_LENGTH,
  toPublicMediaUrl,
} from "@modules/service-providers/service.utils";
import { parseCoord as parseGeoCoord } from "@modules/service-providers/service-geo.utils";
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";
import { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";
import { servicePresenceServiceInstance } from "@modules/service-providers/service-presence.service";
import { serviceCalendarServiceInstance } from "@modules/service-providers/service-calendar.service";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";
import { greenhouseLedgerServiceInstance } from "@modules/service-providers/greenhouse.service";
import { greenhouseProfileOffersIntent } from "@modules/service-providers/greenhouse.rules";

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
      if (!isServiceProviderVerified(targetProfile.trustLevel)) {
        throw new AppError(SERVICE_TARGET_NOT_VERIFIED_MESSAGE, 403);
      }
      const targetCategories = parseStringArray(targetProfile.categories);
      if (!targetCategories.includes(data.category)) {
        throw new AppError(
          "دسته درخواست با ارائه‌دهنده انتخاب‌شده هم‌خوان نیست.",
          400,
        );
      }
    }

    if (data.category === "GREENHOUSE") {
      const target =
        targetServiceProfileId != null
          ? await serviceProfileServiceInstance.requireActiveById(targetServiceProfileId)
          : null;
      const spec = (data.specialtyJson ?? {}) as Record<string, unknown>;
      await greenhouseLedgerServiceInstance.assertRequest({
        userId,
        targetOwnerUserId: target?.ownerUserId ?? null,
        targetSpecialty: target?.specialtyPayload,
        body: {
          intent: spec.intent as never,
          crop: typeof spec.crop === "string" ? spec.crop : null,
          variety: typeof spec.variety === "string" ? spec.variety : null,
          plantKind: typeof spec.plantKind === "string" ? spec.plantKind : null,
          quantity: spec.quantity != null ? Number(spec.quantity) : null,
          unit: typeof spec.unit === "string" ? spec.unit : null,
          supplyMode: typeof spec.supplyMode === "string" ? spec.supplyMode : null,
          orderMode: typeof spec.orderMode === "string" ? spec.orderMode : null,
          fulfillment: spec.fulfillment === "DELIVERY" || spec.fulfillment === "PICKUP" ? spec.fulfillment : null,
          windowFrom: data.windowFrom ?? null,
          windowTo: data.windowTo ?? null,
          targetInventoryId: spec.targetInventoryId != null ? Number(spec.targetInventoryId) : null,
          targetCapacityId: spec.targetCapacityId != null ? Number(spec.targetCapacityId) : null,
          description: data.description ?? null,
          cityId,
          hasTarget: targetServiceProfileId != null,
        },
      });
    }

    const kind = kindFromTarget(targetServiceProfileId);
    const isDirect = kind === "DIRECT_INQUIRY";
    const publicId = randomUUID();
    // Direct opens immediately → 72h show window starts now.
    // Open marketplace waits for admin; clock starts on approve.
    const showUntil = isDirect ? resolveServiceRequestShowDeadline() : null;
    // Phase 2 extension: optional paid visibility boost before insert
    // (platform-settings + wallet), ranking in provider inbox — free path remains default.
    // Open marketplace requests mirror supply RFPs: admin must approve before providers see them.
    const [inserted] = await this.db.instance
      .insert(serviceRequests)
      .values({
        publicId,
        requesterUserId: userId,
        category: data.category,
        kind,
        targetServiceProfileId,
        targetOfferingId,
        title:
          data.title?.trim() ||
          `درخواست ${getServiceCategoryConfig(data.category).labelFa}`,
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
        status: isDirect ? "OPEN" : "PENDING_ADMIN",
        approvalStatus: isDirect ? "APPROVED" : "PENDING",
        deadlineAt: showUntil,
        expiresAt: showUntil,
        providerUnread: isDirect,
      })
      .$returningId();

    await this.replaceRequestMedia(inserted.id, mediaPaths);
    if (isDirect) {
      await this.notifyProvidersForRequest(inserted.id);
    }
    return this.getByIdForUser(userId, inserted.id);
  }

  async listMine(userId: number, query: ServiceRequestMineQuerySchemaType) {
    const { page, limit, category, status, kind, role } = query;

    if (role === "provider") {
      const { profile: ownedProfile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
      const unlockedTrust = await unlockRequestsFromApprovedApplication(this.db.instance, {
        domain: "SERVICE",
        userId,
        profileId: ownedProfile.id,
        trustLevel: ownedProfile.trustLevel,
      });
      const profile =
        unlockedTrust === ownedProfile.trustLevel
          ? ownedProfile
          : { ...ownedProfile, trustLevel: unlockedTrust };
      const providerVerified = isServiceProviderVerified(profile.trustLevel);
      const where = and(
        isNull(serviceRequests.deletedAt),
        isNull(serviceRequests.providerDeletedAt),
        eq(serviceRequests.approvalStatus, "APPROVED"),
        category ? eq(serviceRequests.category, category) : undefined,
        status ? eq(serviceRequests.status, status) : undefined,
        kind ? eq(serviceRequests.kind, kind) : undefined,
        or(
          // My private jobs (accepted / in progress / …)
          eq(serviceRequests.acceptedServiceProfileId, profile.id),
          // Direct requests aimed at me while still open
          and(
            eq(serviceRequests.targetServiceProfileId, profile.id),
            inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
          ),
          // Open marketplace inbox (no winner yet) — only after admin approval + within show window
          and(
            isNull(serviceRequests.targetServiceProfileId),
            isNull(serviceRequests.acceptedServiceProfileId),
            inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
            or(
              isNull(serviceRequests.expiresAt),
              sql`${serviceRequests.expiresAt} > NOW(3)`,
            ),
          ),
          // My pending bids on still-open requests
          sql`EXISTS (
            SELECT 1 FROM service_quotes q
            WHERE q.request_id = ${serviceRequests.id}
              AND q.service_profile_id = ${profile.id}
              AND q.status = 'PENDING'
              AND q.deleted_at IS NULL
              AND ${serviceRequests.status} IN ('OPEN', 'QUOTED')
          )`,
        ),
      );
      const fetchLimit = Math.min(500, Math.max((page + 1) * limit * 4, 80));
      const rows = await this.db.instance
        .select()
        .from(serviceRequests)
        .where(where)
        .orderBy(desc(serviceRequests.createdAt))
        .limit(fetchLimit)
        .offset(0);

      // Filter OPEN inbox to coverage matches in memory (keeps SQL simpler / portable).
      // Scan from offset 0 so unmatched OPEN rows don't starve later pages.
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
        // Once accepted, this is a private job — only the winning provider keeps it.
        if (
          ["ACCEPTED", "DELAYED", "IN_PROGRESS", "COMPLETED"].includes(row.status)
        ) {
          return row.acceptedServiceProfileId === profile.id;
        }
        // Unverified providers cannot receive open or direct marketplace requests.
        if (!providerVerified) return false;
        if (isServiceRequestPastDeadline(row) || row.status === "EXPIRED") {
          // Past show window — only keep if this provider still has a pending bid
          // (they can withdraw); otherwise hide from marketplace.
          return pendingMineIds.has(row.id) || row.targetServiceProfileId === profile.id;
        }
        if (row.targetServiceProfileId === profile.id) return true;
        if (pendingMineIds.has(row.id)) return true;
        if (!isTargetedRequest(row) && ["OPEN", "QUOTED"].includes(row.status)) {
          // Defensive: never surface a job that already has a winner.
          if (row.acceptedServiceProfileId != null) return false;
          return (
            providerMatchesOpenRequest(matchProfile, {
              category: row.category,
              provinceId: row.provinceId,
              cityId: row.cityId,
              jobLatitude: parseGeoCoord(row.jobLatitude),
              jobLongitude: parseGeoCoord(row.jobLongitude),
            }) &&
            (row.category !== "GREENHOUSE" ||
              greenhouseProfileOffersIntent(
                profile.specialtyPayload,
                String(parseSpecialtyJson(row.specialtyJson).intent ?? ""),
              ))
          );
        }
        return false;
      });

      const pageRows = filtered.slice(page * limit, page * limit + limit);
      // Exact when the scan exhausted; otherwise at least what we found for this window.
      const total =
        rows.length < fetchLimit
          ? filtered.length
          : Math.max(filtered.length, (page + 1) * limit);

      return {
        data: await Promise.all(
          pageRows.map(async (row) =>
            this.serializeRequest(await this.hydrateExpiredIfNeeded(row)),
          ),
        ),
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
      data: await Promise.all(
        rows.map(async (row) => this.serializeRequest(await this.hydrateExpiredIfNeeded(row))),
      ),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getByIdForUser(userId: number, id: number) {
    let row = await this.requireRequest(id);
    row = await this.hydrateExpiredIfNeeded(row);
    const isRequester = row.requesterUserId === userId;
    const owned = await serviceProfileServiceInstance.findByOwner(userId);
    const isJob =
      ["ACCEPTED", "DELAYED", "IN_PROGRESS", "COMPLETED"].includes(row.status);
    let isProvider = false;
    if (!isRequester && owned) {
      // Providers never see requests awaiting admin approval.
      if (row.approvalStatus !== "APPROVED" || row.status === "PENDING_ADMIN") {
        throw new AppError(...ErrorDefinitions.Resource.NotFound);
      }
      if (row.status === "EXPIRED" || isServiceRequestPastDeadline(row)) {
        // Expired marketplace jobs are hidden unless this provider already bid.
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
        if (!quote && row.targetServiceProfileId !== owned.id) {
          throw new AppError(...ErrorDefinitions.Resource.NotFound);
        }
      }
      const isAcceptedProvider = row.acceptedServiceProfileId === owned.id;
      if (isJob) {
        // Accepted jobs are private to the winning provider (not other bidders).
        isProvider = isAcceptedProvider;
      } else {
        const [quote] = await this.db.instance
          .select({ id: serviceQuotes.id, status: serviceQuotes.status })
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
          quote?.status === "PENDING" ||
          Boolean(quote);
      }
    }
    if (!isRequester && !isProvider && !isJob) {
      // Untargeted open requests are visible to matching verified providers only
      // while still OPEN / QUOTED (not after accept).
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
          row.approvalStatus === "APPROVED" &&
          ["OPEN", "QUOTED"].includes(row.status) &&
          row.acceptedServiceProfileId == null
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

    const [anyQuote] = await this.db.instance
      .select({ id: serviceQuotes.id })
      .from(serviceQuotes)
      .where(and(eq(serviceQuotes.requestId, id), isNull(serviceQuotes.deletedAt)))
      .limit(1);

    return {
      ...base,
      quotes,
      conversationPublicId,
      canCancel: cancelDecision.allowed,
      cancelBlockedReason: cancelDecision.reason,
      cancelReasonRequired: cancelDecision.requiresReason,
      canRepost:
        isRequester &&
        canRepostServiceRequest({
          ...row,
          hasAnyQuote: anyQuote != null,
        }),
    };
  }

  async createQuote(userId: number, requestId: number, data: CreateServiceQuoteSchemaType, mediaPaths: string[]) {
    const { profile } = await serviceProfileServiceInstance.requireActiveServiceProfile(userId);
    let request = await this.requireRequest(requestId);
    request = await this.hydrateExpiredIfNeeded(request);
    if (request.approvalStatus !== "APPROVED" || request.status === "PENDING_ADMIN") {
      throw new AppError("این درخواست هنوز توسط ادمین تأیید نشده است.", 409);
    }
    if (request.status === "EXPIRED" || isServiceRequestPastDeadline(request)) {
      throw new AppError("مهلت نمایش این درخواست تمام شده است.", 409);
    }
    if (!["OPEN", "QUOTED"].includes(request.status)) {
      throw new AppError("امکان ثبت پیشنهاد برای این درخواست وجود ندارد.", 409);
    }
    if (isTargetedRequest(request) && request.targetServiceProfileId !== profile.id) {
      throw new AppError("این درخواست متعلق به شما نیست.", 403);
    }
    assertServiceProviderVerifiedForMarketplace(profile.trustLevel);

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

    let quoteSpecialty: Record<string, unknown> = { ...(data.specialtyJson ?? {}) };
    if (data.inventoryId != null && data.capacityId != null) {
      throw new AppError("فقط یکی از موجودی یا ظرفیت را به پیشنهاد وصل کنید.", 400);
    }
    if (data.inventoryId != null) quoteSpecialty.inventoryId = data.inventoryId;
    if (data.capacityId != null) quoteSpecialty.capacityId = data.capacityId;
    if (request.category === "GREENHOUSE") {
      const { parseGreenhouseQuoteSpecialty } = await import(
        "@modules/service-providers/greenhouse.rules"
      );
      quoteSpecialty = parseGreenhouseQuoteSpecialty(quoteSpecialty);
      const intent = String(parseSpecialtyJson(request.specialtyJson).intent ?? "");
      if (intent === "CUSTOM" && (data.inventoryId != null || data.capacityId != null)) {
        throw new AppError("درخواست آزاد موجودی یا ظرفیت را رزرو نمی‌کند.", 400);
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
    await serviceCalendarServiceInstance.assertWindowNotBusy(
      profile.id,
      data.proposedWindowFrom,
      data.proposedWindowTo,
    );

    const insertedId = await this.db.instance.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT id FROM service_requests WHERE id = ${requestId} AND deleted_at IS NULL FOR UPDATE`,
      );

      const [lockedRequest] = await tx
        .select({ id: serviceRequests.id, status: serviceRequests.status })
        .from(serviceRequests)
        .where(
          and(
            eq(serviceRequests.id, requestId),
            inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
            isNull(serviceRequests.deletedAt),
          ),
        )
        .limit(1);
      if (!lockedRequest) {
        throw new AppError("امکان ثبت پیشنهاد برای این درخواست وجود ندارد.", 409);
      }

      const [dup] = await tx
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
      if (dup) throw new AppError("پیشنهاد باز برای این درخواست دارید.", 409);

      const [inserted] = await tx
        .insert(serviceQuotes)
        .values({
          requestId,
          serviceProfileId: profile.id,
          offeringId: data.offeringId ?? request.targetOfferingId ?? null,
          price: toDecimalString(data.price)!,
          pricingBasis: data.pricingBasis,
          currency: data.currency,
          proposedWindowFrom: data.proposedWindowFrom,
          proposedWindowTo: data.proposedWindowTo,
          includesOperator: data.includesOperator ?? true,
          message: data.message?.trim() || null,
          specialtyJson: quoteSpecialty,
          status: "PENDING",
        })
        .$returningId();

      await tx
        .update(serviceRequests)
        .set({
          status: lockedRequest.status === "OPEN" ? "QUOTED" : lockedRequest.status,
          quoteCount: sql`${serviceRequests.quoteCount} + 1`,
          requesterUnread: true,
        })
        .where(eq(serviceRequests.id, requestId));

      return inserted.id;
    });

    await this.replaceQuoteMedia(insertedId, mediaPaths);

    await notificationServiceInstance.createForUser(request.requesterUserId, {
      type: "SERVICE_QUOTE",
      title: "پیشنهاد جدید برای درخواست خدمات",
      message: `${profile.name}: پیشنهاد قیمت ثبت شد.`,
      actionUrl: `/services/jobs/${requestId}`,
      metadata: { requestId, quoteId: insertedId },
    });

    return this.getQuote(insertedId);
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
      if (nextFrom == null || nextTo == null) {
        throw new AppError("زمان پیشنهادی الزامی است و قابل حذف نیست.", 400);
      }
      await serviceCalendarServiceInstance.releaseHoldForQuote(quoteId);
      await serviceCalendarServiceInstance.assertWindowNotBusy(
        profile.id,
        nextFrom,
        nextTo,
      );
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

    // Serialize accept + calendar book under request + provider locks (same connection).
    let bookedSlotId: number | null = null;
    let fromStatus = request.status;
    try {
      await this.db.instance.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT id FROM service_requests WHERE id = ${requestId} AND deleted_at IS NULL FOR UPDATE`,
        );

        const [lockedRequest] = await tx
          .select()
          .from(serviceRequests)
          .where(
            and(
              eq(serviceRequests.id, requestId),
              inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
              isNull(serviceRequests.deletedAt),
            ),
          )
          .limit(1);
        if (!lockedRequest) {
          throw new AppError("این درخواست دیگر قابل پذیرش پیشنهاد نیست.", 409);
        }
        fromStatus = lockedRequest.status;

        const [lockedQuote] = await tx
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
        if (!lockedQuote) throw new AppError("پیشنهاد یافت نشد.", 404);

        await tx.execute(
          sql`SELECT id FROM service_profiles WHERE id = ${lockedQuote.serviceProfileId} FOR UPDATE`,
        );

        bookedSlotId = await serviceCalendarServiceInstance.bookHeldSlotForAccept(
          {
            serviceProfileId: lockedQuote.serviceProfileId,
            quoteId: lockedQuote.id,
            requestId,
            from: lockedQuote.proposedWindowFrom,
            to: lockedQuote.proposedWindowTo,
            availabilitySlotId: lockedQuote.availabilitySlotId,
          },
          tx as never,
        );

        let nextSpecialty = parseSpecialtyJson(lockedRequest.specialtyJson);
        if (lockedRequest.category === "GREENHOUSE") {
          const hold = await greenhouseLedgerServiceInstance.applyAcceptHold(
            tx as never,
            lockedRequest,
            lockedQuote,
          );
          if (hold) nextSpecialty = { ...nextSpecialty, greenhouseHold: hold };
        }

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

        const claim = await tx
          .update(serviceRequests)
          .set({
            status: "ACCEPTED",
            acceptedQuoteId: lockedQuote.id,
            acceptedServiceProfileId: lockedQuote.serviceProfileId,
            targetServiceProfileId: lockedQuote.serviceProfileId,
            targetOfferingId: lockedQuote.offeringId,
            bookedSlotId,
            providerUnread: true,
            specialtyJson: nextSpecialty,
          })
          .where(
            and(
              eq(serviceRequests.id, requestId),
              inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
            ),
          );
        const affected =
          Array.isArray(claim) &&
          claim[0] &&
          typeof claim[0] === "object" &&
          "affectedRows" in claim[0]
            ? Number((claim[0] as { affectedRows: number }).affectedRows)
            : 1;
        if (affected === 0) {
          throw new AppError("این درخواست دیگر قابل پذیرش پیشنهاد نیست.", 409);
        }

        await tx.insert(serviceJobEvents).values({
          requestId,
          quoteId,
          actorUserId: userId,
          fromStatus,
          toStatus: "ACCEPTED",
          note: "Quote accepted",
          metadata: { bookedSlotId },
        });
      });
    } catch (error) {
      // Booking runs in the same transaction — a failed claim rolls the BOOKED slot back too.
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
        title: "سفارش خدمات جدید",
        message: `درخواست «${request.title}» پذیرفته شد.`,
        actionUrl: `/services/jobs/${requestId}`,
        metadata: { requestId, quoteId },
        webPush: true,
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

    // Losing bidders: request is no longer available as an open job.
    if (losingQuotes.length > 0) {
      const losingRows = await this.db.instance
        .select({
          ownerUserId: serviceProfiles.ownerUserId,
        })
        .from(serviceQuotes)
        .innerJoin(
          serviceProfiles,
          eq(serviceProfiles.id, serviceQuotes.serviceProfileId),
        )
        .where(
          and(
            inArray(
              serviceQuotes.id,
              losingQuotes.map((q) => q.id),
            ),
            isNull(serviceQuotes.deletedAt),
          ),
        );
      for (const loser of losingRows) {
        if (loser.ownerUserId === owner?.ownerUserId) continue;
        await notificationServiceInstance.createForUser(loser.ownerUserId, {
          type: "SERVICE_JOB",
          title: "این درخواست دیگر باز نیست",
          message: `پیشنهاد دیگری برای «${request.title}» پذیرفته شد؛ دیگر در فهرست درخواست‌ها نمایش داده نمی‌شود.`,
          actionUrl: `/profile/service/manage`,
          metadata: { requestId, status: "ACCEPTED" },
        });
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

    // Always free calendar occupancy when a job ends (cancel or complete).
    if (to === "CANCELLED" || to === "COMPLETED") {
      await serviceCalendarServiceInstance.releaseBookedForRequest(requestId);
      await this.db.instance
        .update(serviceRequests)
        .set({ bookedSlotId: null })
        .where(eq(serviceRequests.id, requestId));
      if (
        request.category === "GREENHOUSE" &&
        ["ACCEPTED", "IN_PROGRESS", "DELAYED"].includes(from)
      ) {
        await this.db.instance.transaction(async (tx) => {
          await greenhouseLedgerServiceInstance.settleHold(
            tx as never,
            request,
            to === "COMPLETED" ? "complete" : "release",
          );
          const spec = parseSpecialtyJson(request.specialtyJson);
          delete spec.greenhouseHold;
          await tx
            .update(serviceRequests)
            .set({ specialtyJson: spec })
            .where(eq(serviceRequests.id, requestId));
        });
      }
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
                : "کار خدمات لغو شد",
              message: cancelReasonText
                ? isRequester
                  ? `کشاورز «${request.title}» را لغو کرد: ${cancelReasonText}`
                  : `ارائه‌دهنده کار «${request.title}» را لغو کرد و زمان آزاد شد: ${cancelReasonText}`
                : isRequester
                  ? `کشاورز درخواست «${request.title}» را لغو کرد.`
                  : `ارائه‌دهنده کار «${request.title}» را لغو کرد و زمان آزاد شد.`,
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
      approvalStatus
        ? and(
            eq(serviceRequests.approvalStatus, approvalStatus),
            approvalStatus === "PENDING" ? eq(serviceRequests.status, "PENDING_ADMIN") : undefined,
          )
        : undefined,
      needle ? persianLike(serviceRequests.title, needle) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          request: serviceRequests,
          requesterPhone: users.phone,
          requesterFirstName: users.firstName,
          requesterLastName: users.lastName,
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
          requesterName:
            [row.requesterFirstName, row.requesterLastName].filter(Boolean).join(" ") || null,
        })),
      ),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async adminGet(id: number) {
    const [row] = await this.db.instance
      .select({
        request: serviceRequests,
        requesterPhone: users.phone,
        requesterFirstName: users.firstName,
        requesterLastName: users.lastName,
      })
      .from(serviceRequests)
      .leftJoin(users, eq(users.id, serviceRequests.requesterUserId))
      .where(and(eq(serviceRequests.id, id), isNull(serviceRequests.deletedAt)))
      .limit(1);
    if (!row) throw createError(Errors.NotFound);
    return {
      ...(await this.serializeRequest(row.request)),
      requesterPhone: row.requesterPhone,
      requesterName:
        [row.requesterFirstName, row.requesterLastName].filter(Boolean).join(" ") || null,
    };
  }

  async adminReview(id: number, data: AdminReviewServiceRequestSchemaType) {
    const request = await this.requireRequest(id);
    if (request.status !== "PENDING_ADMIN" || request.approvalStatus !== "PENDING") {
      throw new AppError("این درخواست در صف بررسی ادمین نیست.", 409);
    }

    if (data.action === "APPROVE") {
      const showUntil = resolveServiceRequestShowDeadline();
      await this.db.instance
        .update(serviceRequests)
        .set({
          approvalStatus: "APPROVED",
          status: "OPEN",
          providerUnread: true,
          deadlineAt: showUntil,
          expiresAt: showUntil,
        })
        .where(eq(serviceRequests.id, id));
      await this.notifyProvidersForRequest(id);
      await notificationServiceInstance.createForUser(request.requesterUserId, {
        type: "SERVICE_REQUEST",
        title: "درخواست خدمت تأیید شد",
        message:
          "درخواست شما تأیید شد و تا ۷۲ ساعت برای خدمات‌دهندگان نمایش داده می‌شود.",
        actionUrl: `/services/jobs/${id}`,
        metadata: { requestId: id },
      });
    } else {
      await this.db.instance
        .update(serviceRequests)
        .set({
          approvalStatus: "REJECTED",
          status: "CANCELLED",
          cancelReason: data.note ?? null,
          cancelledAt: new Date(),
        })
        .where(eq(serviceRequests.id, id));
      await this.releasePendingQuotesForRequest(id);
      await serviceCalendarServiceInstance.releaseBookedForRequest(id);
      await notificationServiceInstance.createForUser(request.requesterUserId, {
        type: "SERVICE_REQUEST",
        title: "درخواست خدمت رد شد",
        message: data.note?.trim() || request.title,
        actionUrl: `/services/jobs/${id}`,
        metadata: { requestId: id },
      });
    }
    return this.adminGet(id);
  }

  /**
   * Reopen an expired no-bid request for another 72h without admin review.
   * Same row — only the show window is refreshed.
   */
  async repost(userId: number, requestId: number) {
    let request = await this.requireRequest(requestId);
    request = await this.hydrateExpiredIfNeeded(request);
    if (request.requesterUserId !== userId) {
      throw new AppError("فقط صاحب درخواست می‌تواند ثبت مجدد کند.", 403);
    }

    const [anyQuote] = await this.db.instance
      .select({ id: serviceQuotes.id })
      .from(serviceQuotes)
      .where(
        and(eq(serviceQuotes.requestId, requestId), isNull(serviceQuotes.deletedAt)),
      )
      .limit(1);

    if (
      !canRepostServiceRequest({
        ...request,
        hasAnyQuote: anyQuote != null,
      })
    ) {
      throw new AppError(
        "ثبت مجدد فقط برای درخواست منقضی بدون پیشنهاد مجاز است.",
        409,
      );
    }

    const showUntil = resolveServiceRequestShowDeadline();
    await this.db.instance
      .update(serviceRequests)
      .set({
        status: "OPEN",
        approvalStatus: "APPROVED",
        deadlineAt: showUntil,
        expiresAt: showUntil,
        providerUnread: true,
        requesterUnread: false,
        cancelReason: null,
        cancelledAt: null,
        cancelledBy: null,
      })
      .where(eq(serviceRequests.id, requestId));

    await this.db.instance.insert(serviceJobEvents).values({
      requestId,
      actorUserId: userId,
      fromStatus: "EXPIRED",
      toStatus: "OPEN",
      note: "Repost — fresh 72h show window",
      metadata: { expiresAt: showUntil.toISOString() },
    });

    await this.notifyProvidersForRequest(requestId);
    return this.getByIdForUser(userId, requestId);
  }

  async expireOpenRequests() {
    const now = new Date();
    const due = await this.db.instance
      .select({ id: serviceRequests.id })
      .from(serviceRequests)
      .where(
        and(
          inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
          isNull(serviceRequests.deletedAt),
          or(
            and(isNotNull(serviceRequests.expiresAt), lte(serviceRequests.expiresAt, now)),
            and(isNotNull(serviceRequests.deadlineAt), lte(serviceRequests.deadlineAt, now)),
          ),
        ),
      );
    if (due.length === 0) return { expired: 0 };
    const ids = due.map((row) => row.id);
    await this.markRequestsExpired(ids);
    return { expired: ids.length };
  }

  private async markRequestsExpired(ids: number[]) {
    if (ids.length === 0) return;
    await this.db.instance
      .update(serviceRequests)
      .set({ status: "EXPIRED" })
      .where(
        and(
          inArray(serviceRequests.id, ids),
          inArray(serviceRequests.status, ["OPEN", "QUOTED"]),
          isNull(serviceRequests.deletedAt),
        ),
      );
    for (const id of ids) {
      await this.releasePendingQuotesForRequest(id);
    }
  }

  /** Soft-expire past-deadline OPEN/QUOTED rows on read so UI stays accurate. */
  private async hydrateExpiredIfNeeded(row: RequestRow): Promise<RequestRow> {
    if (!isServiceRequestPastDeadline(row)) return row;
    await this.markRequestsExpired([row.id]);
    return this.requireRequest(row.id);
  }

  private async notifyProvidersForRequest(requestId: number) {
    const request = await this.requireRequest(requestId);
    if (request.approvalStatus !== "APPROVED" || request.status === "PENDING_ADMIN") {
      return;
    }
    if (isTargetedRequest(request) && request.targetServiceProfileId) {
      const [owner] = await this.db.instance
        .select({ ownerUserId: serviceProfiles.ownerUserId })
        .from(serviceProfiles)
        .where(eq(serviceProfiles.id, request.targetServiceProfileId))
        .limit(1);
      if (owner) {
        await notificationServiceInstance.createForUser(owner.ownerUserId, {
          type: "SERVICE_REQUEST",
          title: "درخواست مستقیم خدمات",
          message: request.title,
          actionUrl: `/services/jobs/${requestId}`,
          metadata: { requestId },
          webPush: true,
        });
        await requestAlertSmsServiceInstance.notifyUsers([owner.ownerUserId], {
          kind: "service",
          title: request.title,
          requestId,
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
        specialtyPayload: serviceProfiles.specialtyPayload,
        latitude: serviceProfiles.latitude,
        longitude: serviceProfiles.longitude,
      })
      .from(serviceProfiles)
      .where(
        and(
          eq(serviceProfiles.status, "ACTIVE"),
          isNull(serviceProfiles.deletedAt),
          gte(serviceProfiles.trustLevel, SERVICE_TRUST_LEVEL.VERIFIED),
        ),
      )
      .limit(200);

    const matched = providers.filter((p) => {
      if (
        !providerMatchesOpenRequest(buildServiceMatchProfile(p), {
          category: request.category,
          provinceId: request.provinceId,
          cityId: request.cityId,
          jobLatitude: parseGeoCoord(request.jobLatitude),
          jobLongitude: parseGeoCoord(request.jobLongitude),
        })
      ) {
        return false;
      }
      if (request.category !== "GREENHOUSE") return true;
      return greenhouseProfileOffersIntent(
        p.specialtyPayload,
        String(parseSpecialtyJson(request.specialtyJson).intent ?? ""),
      );
    });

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
    await requestAlertSmsServiceInstance.notifyUsers(
      matched.slice(0, 40).map((p) => p.ownerUserId),
      { kind: "service", title: request.title, requestId },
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

    const pendingCount = Number(pending) || 0;

    if (["OPEN", "QUOTED"].includes(request.status)) {
      await this.db.instance
        .update(serviceRequests)
        .set({
          quoteCount: pendingCount,
          status: pendingCount > 0 ? "QUOTED" : "OPEN",
        })
        .where(eq(serviceRequests.id, requestId));
      return;
    }

    // Keep quoteCount accurate after expire/withdraw so UI and repost rules stay honest.
    if (request.status === "EXPIRED") {
      await this.db.instance
        .update(serviceRequests)
        .set({ quoteCount: pendingCount })
        .where(eq(serviceRequests.id, requestId));
    }
  }
}

export const serviceRequestServiceInstance = new ServiceRequestService(dbServiceInstance);
