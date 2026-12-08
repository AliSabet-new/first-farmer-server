import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, like, lte, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";

import { businessProfiles, cities, provinces, users } from "@/config";
import { ErrorDefinitions, patchPayload, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { UploadedFileDetails } from "@/common/types/express";
import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import {
  GOODS_BUSINESS_KINDS,
  PRODUCT_ACTIVITY_CATEGORIES,
  SUPPLY_DELIVERY_KIND_LABELS,
  type BusinessKind,
  type SupplyDeliveryKind,
} from "@/config/schema/enums";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { requestAlertSmsServiceInstance } from "@modules/request-alert-sms/request-alert-sms.service";
import { conversationServiceInstance } from "@modules/conversation";
import { businessServiceInstance } from "@modules/business/business.service";
import { TRUST_LEVEL } from "@modules/business/supplier-trust.constants";
import { assertBusinessAllowsInquiry } from "@modules/supply/listing-buy-link";
import {
  assertSupplierVerifiedForMarketplace,
  isSupplierVerified,
} from "@modules/business/trust-access.utils";
import { unlockRequestsFromApprovedApplication } from "@modules/business/national-id-uniqueness.utils";
import {
  assertCanBidOnRequest,
  assertNotSelfDeal,
  isRequestDeadlinePassed,
  resolveRequestDeadline,
  shiftRequestDeadlineFromApproval,
  supplyOrderBuyerUrl,
  supplyOrderSupplierUrl,
  supplyRequestBuyerUrl,
  supplyRequestSupplierUrl,
} from "@modules/supply/supply.utils";
import {
  addDays,
  buildSupplierMatchProfile,
  compareInboxRequests,
  computeContractAmounts,
  computeWaveOpensAt,
  isSupplierInboxMatch,
  resolveMaxBidsForRequest,
  type RequestMatchRow,
} from "@modules/supply/supply-matching.utils";
import {
  buildSupplyContractRef,
  childBusinessProfileTable,
  supplyStack,
  type SupplyNotifyRequestType,
} from "@modules/supply/supply-kind.utils";
import { supplyRfpCreditsServiceInstance } from "@modules/supply/supply-rfp-credits.service";
import { supplyContractServiceInstance } from "@modules/supply/supply-contract.service";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import {
  computeRemainingSupplyQuantity,
  fetchAcceptedSupplyQuantitiesByRequestId,
  getAcceptedSupplyQuantity,
} from "@modules/supply/supply-fulfillment.utils";
import type {
  AdminSupplyRequestListQuerySchemaType,
  AdminSupplyRequestReviewSchemaType,
  CreatePriceInquirySchemaType,
  CreateSupplyBidSchemaType,
  CreateSupplyRequestSchemaType,
  PatchSupplyOrderSchemaType,
  SupplyMineQuerySchemaType,
  SupplyOrdersMineQuerySchemaType,
  UpdateSupplyBidSchemaType,
} from "@modules/supply/supply-request.dto";

const tables = supplyStack;

const inactiveSupplierMessage = (kind: BusinessKind) => {
  if (kind === "PRODUCT") return "این کسب‌وکار تامین‌کننده محصول فعال نیست.";
  if (kind === "INPUTS") return "این کسب‌وکار تامین‌کننده نهاده فعال نیست.";
  return "این کسب‌وکار تأمین‌کننده تجهیزات فعال نیست.";
};

const toStoredPublicPath = (raw?: string | null) => {
  if (!raw) return null;
  return toPublicStoragePath(raw)?.replace(/^\//, "") ?? raw.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
};

export class SupplyRequestService {
  constructor(private readonly db: DBService) {}

  async createRequest(
    userId: number,
    kind: BusinessKind,
    data: CreateSupplyRequestSchemaType,
    referenceImage?: UploadedFileDetails | null,
  ) {
    const t = tables(kind);
    let targetBusinessId = data.targetBusinessId ?? null;
    let listingId = data.listingId ?? null;
    let unit = data.unit ?? null;

    if (listingId != null) {
      const listing = await this.requireActiveListing(kind, listingId);
      await assertBusinessAllowsInquiry(this.db.instance, listing.businessId);
      targetBusinessId = listing.businessId;
      unit = unit ?? listing.unit;
    }

    if (targetBusinessId != null) {
      await assertBusinessAllowsInquiry(this.db.instance, targetBusinessId);
    }

    if (data.visibility === "DIRECT") {
      if (targetBusinessId == null) throw new AppError("کسب‌وکار مقصد الزامی است.", 400);
      const { parent } = await businessServiceInstance.requireActiveChild(kind, targetBusinessId);
      assertNotSelfDeal(userId, parent.ownerUserId);
    }

    const city = await this.requireDeliveryCity(data.cityId);

    const deadlineAt = resolveRequestDeadline(data.deadlineAt ?? null);
    const isOpen = data.visibility === "OPEN";
    // PRODUCT productType is free-text variety — never use it as a match specialty.
    // INPUTS/EQUIPMENT productType is the activity category enum chip.
    const rawCategories =
      data.activityCategories?.length
        ? data.activityCategories
        : kind !== "PRODUCT" && data.productType?.trim()
          ? [data.productType.trim()]
          : [];
    const productSpecialty = new Set<string>(PRODUCT_ACTIVITY_CATEGORIES);
    const activityCategories =
      kind === "PRODUCT"
        ? rawCategories.filter((category) => productSpecialty.has(category))
        : rawCategories;

    const [inserted] = await this.db.instance
      .insert(t.requests)
      .values({
        requesterUserId: userId,
        visibility: data.visibility,
        requestKind: "RFP",
        targetBusinessId,
        listingId,
        title: data.title,
        productType: data.productType ?? null,
        description: data.description ?? null,
        referenceImagePath: toStoredPublicPath(referenceImage?.path ?? referenceImage?.url) ?? null,
        quantity: data.quantity != null ? toDecimalString(data.quantity) : null,
        unit,
        provinceId: city.provinceId,
        cityId: city.cityId,
        deliveryMode: data.deliveryMode,
        pricePreference: data.pricePreference,
        budgetPrice: data.budgetPrice != null ? toDecimalString(data.budgetPrice) : null,
        deadlineAt,
        expiresAt: deadlineAt,
        activityCategories,
        status: isOpen ? "PENDING_ADMIN" : "OPEN",
        approvalStatus: isOpen ? "PENDING" : "APPROVED",
        ownerUnread: !isOpen,
      })
      .$returningId();

    if (!isOpen && targetBusinessId) {
      await this.notifyBusinessOwner(kind, targetBusinessId, t.notifyRequest, "درخواست تامین جدید", data.title, inserted.id);
    }

    return this.getRequestForUser(userId, kind, inserted.id);
  }

  async createPriceInquiry(
    userId: number,
    kind: BusinessKind,
    data: CreatePriceInquirySchemaType,
    referenceImage?: UploadedFileDetails | null,
  ) {
    const t = tables(kind);
    const listing = await this.requireActiveListing(kind, data.listingId);
    await assertBusinessAllowsInquiry(this.db.instance, listing.businessId);
    const { parent } = await businessServiceInstance.requireActiveChild(kind, listing.businessId);
    assertNotSelfDeal(userId, parent.ownerUserId);

    const city = await this.requireDeliveryCity(data.cityId);

    const deadlineAt = resolveRequestDeadline();
    const [inserted] = await this.db.instance
      .insert(t.requests)
      .values({
        requesterUserId: userId,
        visibility: "DIRECT",
        requestKind: "PRICE_INQUIRY",
        targetBusinessId: listing.businessId,
        listingId: listing.id,
        title: listing.title,
        description: data.message ?? null,
        referenceImagePath: toStoredPublicPath(referenceImage?.path ?? referenceImage?.url) ?? null,
        quantity: toDecimalString(data.quantity),
        unit: listing.priceUnit ?? listing.unit,
        provinceId: city.provinceId,
        cityId: city.cityId,
        deliveryMode: "FLEXIBLE",
        pricePreference: "AWAITING_SUPPLIER",
        deadlineAt,
        expiresAt: deadlineAt,
        status: "OPEN",
        approvalStatus: "APPROVED",
        ownerUnread: true,
      })
      .$returningId();

    await this.notifyBusinessOwner(
      kind,
      listing.businessId,
      t.notifyRequest,
      "استعلام قیمت جدید",
      listing.title,
      inserted.id,
    );

    return this.getRequestForUser(userId, kind, inserted.id);
  }

  async getPriceInquiryUnreadCounts(userId: number) {
    const [buyerProduct, buyerInputs, buyerEquipment] = await Promise.all([
      this.countRequesterUnread("PRODUCT", userId),
      this.countRequesterUnread("INPUTS", userId),
      this.countRequesterUnread("EQUIPMENT", userId),
    ]);
    const buyerUnread = buyerProduct + buyerInputs + buyerEquipment;

    const parent = await businessServiceInstance.findParentByOwner(userId);
    let supplierUnread = 0;
    if (parent) {
      const [productUnread, inputsUnread, equipmentUnread] = await Promise.all([
        this.countOwnerUnread("PRODUCT", parent.id),
        this.countOwnerUnread("INPUTS", parent.id),
        this.countOwnerUnread("EQUIPMENT", parent.id),
      ]);
      supplierUnread = productUnread + inputsUnread + equipmentUnread;
    }

    return {
      buyerUnread,
      supplierUnread,
      unread: buyerUnread + supplierUnread,
    };
  }

  async listMineAsRequester(userId: number, kind: BusinessKind, query: SupplyMineQuerySchemaType) {
    const t = tables(kind);
    const { page, limit, status } = query;
    const where = and(
      eq(t.requests.requesterUserId, userId),
      isNull(t.requests.deletedAt),
      isNull(t.requests.requesterDeletedAt),
      status ? eq(t.requests.status, status) : undefined,
    );
    const [rows, [{ total }]] = await Promise.all([
      this.db.instance.select().from(t.requests).where(where).orderBy(desc(t.requests.createdAt)).limit(limit).offset(page * limit),
      this.db.instance.select({ total: count() }).from(t.requests).where(where),
    ]);
    const syncedInquiries = await this.syncAnsweredPriceInquiries(kind, rows);
    const synced = await this.syncRequestLifecycle(kind, syncedInquiries);
    const withCounts = await this.withProposalCounts(kind, synced);
    const withFulfillment = await this.withFulfillmentQuantities(kind, withCounts);
    const enriched = await this.enrichRequestRows(kind, withFulfillment);
    return {
      data: enriched.map((row) => ({ ...row, supplierUnread: row.ownerUnread })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listInbox(userId: number, kind: BusinessKind, query: SupplyMineQuerySchemaType) {
    if (query.requestKind === "PRICE_INQUIRY") {
      return this.listOwnerPriceInquiries(userId, kind, query);
    }

    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    const child = await businessServiceInstance.findChild(kind, parent.id);
    if (!child || child.status !== "ACTIVE") {
      throw new AppError(inactiveSupplierMessage(kind), 403);
    }

    const [business] = await this.db.instance
      .select({ trustLevel: businessProfiles.trustLevel })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, parent.id))
      .limit(1);

    const trustLevel = await unlockRequestsFromApprovedApplication(this.db.instance, {
      domain: "GOODS",
      userId,
      profileId: parent.id,
      trustLevel: business?.trustLevel ?? 1,
    });
    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const quota = await supplyRfpCreditsServiceInstance.getQuotaSummary(
      parent.id,
      trustLevel,
      settings,
    );

    if (!isSupplierVerified(trustLevel)) {
      const { page, limit } = query;
      return {
        data: [],
        pagination: buildPagePagination(page, limit, 0),
        quota,
        requiresVerification: true as const,
      };
    }

    const supplier = buildSupplierMatchProfile({
      businessId: parent.id,
      trustLevel,
      activityCategories: child.activityCategories,
      coverageProvinceIds: child.coverageProvinceIds,
      coverageNationwide: child.coverageNationwide,
      coverageExport: child.coverageExport,
      cityId: child.cityId,
      provinceId: child.provinceId,
    });

    const t = tables(kind);
    const { page, limit, status } = query;
    const where = and(
      isNull(t.requests.deletedAt),
      isNull(t.requests.ownerDeletedAt),
      eq(t.requests.approvalStatus, "APPROVED"),
      ne(t.requests.requesterUserId, userId),
      ne(t.requests.requestKind, "PRICE_INQUIRY"),
      // Supplier inbox is actionable RFPs only (OPEN). Expired/fulfilled stay off the list.
      status ? eq(t.requests.status, status) : eq(t.requests.status, "OPEN"),
      or(eq(t.requests.visibility, "OPEN"), eq(t.requests.targetBusinessId, parent.id)),
    );

    const rows = await this.db.instance
      .select()
      .from(t.requests)
      .where(where)
      .orderBy(desc(t.requests.createdAt));

    const syncedInquiries = await this.syncAnsweredPriceInquiries(kind, rows);
    const synced = await this.syncRequestLifecycle(kind, syncedInquiries);

    const cityIds = [...new Set(synced.map((row) => row.cityId).filter((id): id is number => id != null))];
    const cityProvinceById = await this.loadCityProvinceMap(cityIds);
    const now = new Date();
    const waveOptions = { enabled: settings.waves.enabled };

    const matched = synced
      .filter((row) => row.status === "OPEN")
      .filter((row) => isSupplierInboxMatch(row as RequestMatchRow, supplier, cityProvinceById, now, waveOptions))
      .sort((a, b) => compareInboxRequests(a as RequestMatchRow, b as RequestMatchRow, now));

    const withCounts = await this.withProposalCounts(kind, matched);
    const withFulfillment = await this.withFulfillmentQuantities(kind, withCounts);
    const actionable = withFulfillment.filter((row) => {
      const remaining = Number(row.remainingQuantity);
      const requested = Number(row.quantity ?? 0);
      if (requested > 0 && Number.isFinite(remaining) && remaining <= 0) return false;
      return true;
    });

    const total = actionable.length;
    const paged = actionable.slice(page * limit, page * limit + limit);
    const enriched = await this.enrichRequestRows(kind, paged);
    const withMyBids = await this.withMyPendingBidFlags(kind, parent.id, enriched);

    return {
      data: withMyBids.map((row) => ({ ...row, supplierUnread: row.ownerUnread })),
      pagination: buildPagePagination(page, limit, total),
      quota,
      requiresVerification: false as const,
    };
  }

  async listOwnerPriceInquiries(userId: number, kind: BusinessKind, query: SupplyMineQuerySchemaType) {
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    const child = await businessServiceInstance.findChild(kind, parent.id);
    if (!child || child.status !== "ACTIVE") {
      throw new AppError(inactiveSupplierMessage(kind), 403);
    }

    const t = tables(kind);
    const { page, limit, status } = query;
    const where = and(
      eq(t.requests.requestKind, "PRICE_INQUIRY"),
      eq(t.requests.targetBusinessId, parent.id),
      ne(t.requests.requesterUserId, userId),
      isNull(t.requests.deletedAt),
      isNull(t.requests.ownerDeletedAt),
      status ? eq(t.requests.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(t.requests)
        .where(where)
        .orderBy(desc(t.requests.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(t.requests).where(where),
    ]);

    const syncedInquiries = await this.syncAnsweredPriceInquiries(kind, rows);
    const withCounts = await this.withProposalCounts(kind, syncedInquiries);
    const enriched = await this.enrichRequestRows(kind, withCounts);

    return {
      data: enriched.map((row) => ({ ...row, supplierUnread: row.ownerUnread })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async getRequestForUser(userId: number, kind: BusinessKind, id: number) {
    const t = tables(kind);
    const [row] = await this.db.instance
      .select()
      .from(t.requests)
      .where(and(eq(t.requests.id, id), isNull(t.requests.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const [syncedInquiry] = await this.syncAnsweredPriceInquiries(kind, [row]);
    const [synced] = await this.syncRequestLifecycle(kind, [syncedInquiry ?? row]);
    const request = synced ?? syncedInquiry ?? row;

    const parent = await businessServiceInstance.findParentByOwner(userId);
    const isRequester = request.requesterUserId === userId;
    const isOwner = parent != null && (request.targetBusinessId === parent.id || request.visibility === "OPEN");
    if (!isRequester && !isOwner) throw new AppError(...ErrorDefinitions.Http.Forbidden);

    if (isOwner && !isRequester && request.visibility === "OPEN" && parent != null) {
      const child = await businessServiceInstance.findChild(kind, parent.id);
      if (!child) throw new AppError(...ErrorDefinitions.Http.Forbidden);

      const [business] = await this.db.instance
        .select({ trustLevel: businessProfiles.trustLevel })
        .from(businessProfiles)
        .where(eq(businessProfiles.id, parent.id))
        .limit(1);

      if (request.requestKind !== "PRICE_INQUIRY") {
        assertSupplierVerifiedForMarketplace(business?.trustLevel);
      }

      const supplier = buildSupplierMatchProfile({
        businessId: parent.id,
        trustLevel: business?.trustLevel ?? 1,
        activityCategories: child.activityCategories,
        coverageProvinceIds: child.coverageProvinceIds,
      coverageNationwide: child.coverageNationwide,
      coverageExport: child.coverageExport,
      cityId: child.cityId,
      provinceId: child.provinceId,
    });
      const cityProvinceById = await this.loadCityProvinceMap(
        request.cityId != null ? [request.cityId] : [],
      );
      const settings = await platformSettingsServiceInstance.get("supply_marketplace");
      if (
        !isSupplierInboxMatch(request as RequestMatchRow, supplier, cityProvinceById, new Date(), {
          enabled: settings.waves.enabled,
        })
      ) {
        throw new AppError(...ErrorDefinitions.Http.Forbidden);
      }

      await supplyRfpCreditsServiceInstance.assertCanViewOpenRequest(
        parent.id,
        kind,
        id,
        supplier.trustLevel,
        settings,
      );
    }

    if (request.requestKind === "PRICE_INQUIRY") {
      if (isRequester && request.requesterDeletedAt) {
        throw new AppError(...ErrorDefinitions.Resource.NotFound);
      }
      if (
        parent != null &&
        request.targetBusinessId === parent.id &&
        request.ownerDeletedAt
      ) {
        throw new AppError(...ErrorDefinitions.Resource.NotFound);
      }
    }

    const bids = await this.enrichBids(
      kind,
      await this.visibleBids(kind, request, userId, parent?.id ?? null),
    );

    let requesterUnread = request.requesterUnread;
    let ownerUnread = request.ownerUnread;
    if (request.requestKind === "PRICE_INQUIRY") {
      await this.markPriceInquiryRead(kind, request, userId, parent?.id ?? null);
      if (isRequester) requesterUnread = false;
      if (parent != null && request.targetBusinessId === parent.id) ownerUnread = false;
    }

    const [withFulfillment] = await this.withFulfillmentQuantities(kind, [request]);
    const [enriched] = await this.enrichRequestRows(kind, [withFulfillment ?? request]);

    return {
      ...(enriched ?? withFulfillment ?? request),
      requesterUnread,
      ownerUnread,
      supplierUnread: ownerUnread,
      bids,
    };
  }

  async cancelRequest(userId: number, kind: BusinessKind, id: number) {
    const t = tables(kind);
    const [row] = await this.db.instance
      .select()
      .from(t.requests)
      .where(and(eq(t.requests.id, id), isNull(t.requests.deletedAt)))
      .limit(1);
    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    if (row.requestKind === "PRICE_INQUIRY") {
      return this.deletePriceInquiry(userId, kind, id);
    }

    if (row.requesterUserId !== userId) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }
    if (row.status !== "OPEN" && row.status !== "PENDING_ADMIN") {
      throw new AppError("این درخواست قابل لغو نیست.", 409);
    }

    await this.db.instance.update(t.requests).set({ status: "CANCELLED" }).where(eq(t.requests.id, id));
    await this.db.instance
      .update(t.bids)
      .set({ status: "REJECTED" })
      .where(and(eq(t.bids.requestId, id), eq(t.bids.status, "PENDING")));
    return { id, cancelled: true };
  }

  /** Hide a price inquiry for the current party. Unanswered requester deletes remove it from the supplier inbox too. */
  async deletePriceInquiry(userId: number, kind: BusinessKind, id: number) {
    const t = tables(kind);
    const [row] = await this.db.instance
      .select()
      .from(t.requests)
      .where(and(eq(t.requests.id, id), isNull(t.requests.deletedAt)))
      .limit(1);
    if (!row || row.requestKind !== "PRICE_INQUIRY") {
      throw new AppError(...ErrorDefinitions.Resource.NotFound);
    }

    const parent = await businessServiceInstance.findParentByOwner(userId);
    const isRequester = row.requesterUserId === userId;
    const isTargetSupplier = parent != null && row.targetBusinessId === parent.id;
    if (!isRequester && !isTargetSupplier) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }

    const now = new Date();
    if (isRequester) {
      if (row.requesterDeletedAt) {
        throw new AppError(...ErrorDefinitions.Resource.NotFound);
      }

      const [{ bidCount }] = await this.db.instance
        .select({ bidCount: count() })
        .from(t.bids)
        .where(and(eq(t.bids.requestId, id), isNull(t.bids.deletedAt)));
      const hasSupplierReply = Number(bidCount ?? 0) > 0;

      if (hasSupplierReply) {
        await this.db.instance
          .update(t.requests)
          .set({
            requesterDeletedAt: now,
            requesterUnread: false,
          })
          .where(eq(t.requests.id, id));
      } else {
        await this.db.instance
          .update(t.requests)
          .set({
            requesterDeletedAt: now,
            ownerDeletedAt: now,
            deletedAt: now,
            requesterUnread: false,
            ownerUnread: false,
            status: "CANCELLED",
          })
          .where(eq(t.requests.id, id));
      }

      return { id, deleted: true, removedForSupplier: !hasSupplierReply };
    }

    if (row.ownerDeletedAt) {
      throw new AppError(...ErrorDefinitions.Resource.NotFound);
    }
    const bothSidesGone = row.requesterDeletedAt != null;
    await this.db.instance
      .update(t.requests)
      .set({
        ownerDeletedAt: now,
        ownerUnread: false,
        ...(bothSidesGone ? { deletedAt: now } : {}),
      })
      .where(eq(t.requests.id, id));

    return { id, deleted: true, removedForSupplier: false };
  }

  async createBid(
    userId: number,
    kind: BusinessKind,
    requestId: number,
    data: CreateSupplyBidSchemaType,
    mediaPaths: string[] = [],
  ) {
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    const child = await businessServiceInstance.findChild(kind, parent.id);
    if (!child || child.status !== "ACTIVE") {
      throw new AppError(inactiveSupplierMessage(kind), 403);
    }

    const t = tables(kind);
    const [request] = await this.db.instance
      .select()
      .from(t.requests)
      .where(and(eq(t.requests.id, requestId), isNull(t.requests.deletedAt)))
      .limit(1);
    if (!request) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (isRequestDeadlinePassed(request) && request.status === "OPEN") {
      await this.markRequestsExpired(kind, [request.id]);
      throw new AppError("مهلت این درخواست به پایان رسیده است.", 409);
    }
    assertCanBidOnRequest(request);
    if (request.visibility === "DIRECT" && request.targetBusinessId !== parent.id) {
      throw new AppError("این درخواست برای کسب‌وکار شما نیست.", 403);
    }
    assertNotSelfDeal(request.requesterUserId, parent.ownerUserId);
    const bidUnit = data.unit ?? request.unit ?? null;

    if (request.visibility === "OPEN" && request.requestKind !== "PRICE_INQUIRY") {
      const [business] = await this.db.instance
        .select({ trustLevel: businessProfiles.trustLevel })
        .from(businessProfiles)
        .where(eq(businessProfiles.id, parent.id))
        .limit(1);
      assertSupplierVerifiedForMarketplace(business?.trustLevel);
      const supplier = buildSupplierMatchProfile({
        businessId: parent.id,
        trustLevel: business?.trustLevel ?? 1,
        activityCategories: child.activityCategories,
        coverageProvinceIds: child.coverageProvinceIds,
      coverageNationwide: child.coverageNationwide,
      coverageExport: child.coverageExport,
      cityId: child.cityId,
      provinceId: child.provinceId,
    });
      const cityProvinceById = await this.loadCityProvinceMap(
        request.cityId != null ? [request.cityId] : [],
      );
      const settings = await platformSettingsServiceInstance.get("supply_marketplace");
      if (
        !isSupplierInboxMatch(request as RequestMatchRow, supplier, cityProvinceById, new Date(), {
          enabled: settings.waves.enabled,
        })
      ) {
        throw new AppError("این درخواست در محدوده فعالیت شما نیست.", 403);
      }
    }

    if (data.listingId != null) {
      const listing = await this.requireActiveListing(kind, data.listingId);
      if (listing.businessId !== parent.id) throw new AppError("این محصول متعلق به کسب‌وکار شما نیست.", 400);
    }

    if (request.requestKind !== "PRICE_INQUIRY") {
      const acceptedQuantity = await getAcceptedSupplyQuantity(this.db.instance, t.bids, requestId);
      const remainingQuantity = computeRemainingSupplyQuantity(request.quantity ?? 0, acceptedQuantity);
      if (remainingQuantity <= 0) {
        await this.markRequestsFulfilled(kind, [requestId]);
        throw new AppError("این درخواست کاملاً تأمین شده است.", 409);
      }
      if (data.availableQty != null && data.availableQty > remainingQuantity) {
        throw new AppError("مقدار پیشنهادی از مقدار باقی‌مانده درخواست بیشتر است.", 400);
      }
    }

    if (mediaPaths.length > 5) {
      throw new AppError("حداکثر ۵ تصویر برای پیشنهاد مجاز است.", 400);
    }

    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    if (settings.bidLimits.enforceBidCaps && request.requestKind !== "PRICE_INQUIRY") {
      const maxBids = resolveMaxBidsForRequest(request, settings);
      if (maxBids != null) {
        const [{ pending }] = await this.db.instance
          .select({ pending: count() })
          .from(t.bids)
          .where(
            and(eq(t.bids.requestId, requestId), eq(t.bids.status, "PENDING"), isNull(t.bids.deletedAt)),
          );
        if (Number(pending) >= maxBids) {
          throw new AppError("ظرفیت پیشنهاد برای این درخواست تکمیل شده است.", 409);
        }
      }
    }

    const depositAmount =
      data.depositAmount != null && data.depositAmount > 0 ? toDecimalString(data.depositAmount) : null;

    const [existingPending] = await this.db.instance
      .select()
      .from(t.bids)
      .where(
        and(
          eq(t.bids.requestId, requestId),
          eq(t.bids.businessId, parent.id),
          eq(t.bids.status, "PENDING"),
          isNull(t.bids.deletedAt),
        ),
      )
      .limit(1);

    // Revise the open pending bid instead of creating a duplicate.
    if (existingPending) {
      await this.db.instance
        .update(t.bids)
        .set({
          price: toDecimalString(data.price)!,
          unit: bidUnit,
          message: data.message ?? null,
          availableQty: data.availableQty != null ? toDecimalString(data.availableQty) : null,
          deliveryDays: data.deliveryDays ?? null,
          deliveryKind: data.deliveryKind,
          listingId: data.listingId ?? null,
          depositAmount,
        })
        .where(eq(t.bids.id, existingPending.id));

      const storedPaths = mediaPaths
        .map((path) => toStoredPublicPath(path))
        .filter((path): path is string => Boolean(path));
      if (storedPaths.length > 0) {
        await this.db.instance.delete(t.bidMedia).where(eq(t.bidMedia.bidId, existingPending.id));
        await this.db.instance.insert(t.bidMedia).values(
          storedPaths.map((filePath, sortOrder) => ({
            bidId: existingPending.id,
            filePath,
            sortOrder,
          })),
        );
      }

      if (request.requestKind === "PRICE_INQUIRY") {
        await this.db.instance
          .update(t.requests)
          .set({ status: "CLOSED", requesterUnread: true })
          .where(eq(t.requests.id, requestId));
      } else {
        await this.db.instance
          .update(t.requests)
          .set({ requesterUnread: true })
          .where(eq(t.requests.id, requestId));
      }

      const [enriched] = await this.enrichBids(
        kind,
        await this.db.instance.select().from(t.bids).where(eq(t.bids.id, existingPending.id)).limit(1),
      );
      return enriched;
    }

    try {
      const [inserted] = await this.db.instance
        .insert(t.bids)
        .values({
          requestId,
          businessId: parent.id,
          price: toDecimalString(data.price)!,
          unit: bidUnit,
          message: data.message ?? null,
          availableQty: data.availableQty != null ? toDecimalString(data.availableQty) : null,
          deliveryDays: data.deliveryDays ?? null,
          deliveryKind: data.deliveryKind,
          listingId: data.listingId ?? null,
          depositAmount,
          status: "PENDING",
        })
        .$returningId();

      const storedPaths = mediaPaths
        .map((path) => toStoredPublicPath(path))
        .filter((path): path is string => Boolean(path));
      if (storedPaths.length > 0) {
        await this.db.instance.insert(t.bidMedia).values(
          storedPaths.map((filePath, sortOrder) => ({
            bidId: inserted.id,
            filePath,
            sortOrder,
          })),
        );
      }

      // Price-inquiry replies stay on the messages unread badge (no push notification).
      if (request.requestKind === "PRICE_INQUIRY") {
        await this.db.instance
          .update(t.requests)
          .set({ status: "CLOSED", requesterUnread: true })
          .where(eq(t.requests.id, requestId));
      } else {
        await this.db.instance
          .update(t.requests)
          .set({
            requesterUnread: true,
            bidCount: sql`${t.requests.bidCount} + 1`,
          })
          .where(eq(t.requests.id, requestId));
        await notificationServiceInstance.createForUser(request.requesterUserId, {
          type: t.notifyBid,
          title: "پیشنهاد جدید",
          message: request.title,
          actionUrl: supplyRequestBuyerUrl(requestId, kind),
          metadata: { requestId, bidId: inserted.id, kind },
        });
      }

      const [enriched] = await this.enrichBids(
        kind,
        await this.db.instance.select().from(t.bids).where(eq(t.bids.id, inserted.id)).limit(1),
      );
      return enriched;
    } catch (error) {
      const mysqlError =
        error && typeof error === "object" && "cause" in error && error.cause && typeof error.cause === "object"
          ? (error.cause as { code?: string })
          : error && typeof error === "object"
            ? (error as { code?: string })
            : null;
      if (mysqlError?.code === "ER_DUP_ENTRY") {
        throw new AppError("برای این درخواست قبلاً پیشنهاد ثبت کرده‌اید. آن را ویرایش کنید.", 409);
      }
      throw error;
    }
  }

  async updateBid(userId: number, kind: BusinessKind, bidId: number, data: UpdateSupplyBidSchemaType) {
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    const t = tables(kind);
    const [bid] = await this.db.instance
      .select()
      .from(t.bids)
      .where(and(eq(t.bids.id, bidId), eq(t.bids.businessId, parent.id), isNull(t.bids.deletedAt)))
      .limit(1);
    if (!bid) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (bid.status !== "PENDING") throw new AppError("این پیشنهاد قابل ویرایش نیست.", 409);

    const [request] = await this.db.instance.select().from(t.requests).where(eq(t.requests.id, bid.requestId)).limit(1);
    if (!request) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (isRequestDeadlinePassed(request) && request.status === "OPEN") {
      await this.markRequestsExpired(kind, [request.id]);
      throw new AppError("مهلت این درخواست به پایان رسیده است.", 409);
    }
    assertCanBidOnRequest(request);

    if (request.requestKind !== "PRICE_INQUIRY" && data.availableQty != null) {
      const acceptedQuantity = await getAcceptedSupplyQuantity(this.db.instance, t.bids, bid.requestId);
      const remainingQuantity = computeRemainingSupplyQuantity(request.quantity ?? 0, acceptedQuantity);
      if (data.availableQty > remainingQuantity) {
        throw new AppError("مقدار پیشنهادی از مقدار باقی‌مانده درخواست بیشتر است.", 400);
      }
    }

    const payload = patchPayload({
      price: data.price !== undefined ? String(data.price) : undefined,
      unit: data.unit === undefined ? undefined : data.unit,
      message: data.message,
      availableQty: data.availableQty !== undefined ? toDecimalString(data.availableQty) : undefined,
      deliveryDays: data.deliveryDays,
      deliveryKind: data.deliveryKind,
      listingId: data.listingId,
      depositAmount:
        data.depositAmount !== undefined
          ? data.depositAmount != null && data.depositAmount > 0
            ? toDecimalString(data.depositAmount)
            : null
          : undefined,
    });
    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(t.bids).set(payload).where(eq(t.bids.id, bidId));
    }
    const [updated] = await this.db.instance.select().from(t.bids).where(eq(t.bids.id, bidId)).limit(1);
    if (!updated) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    const [enriched] = await this.enrichBids(kind, [updated]);
    return enriched ?? updated;
  }

  async withdrawBid(userId: number, kind: BusinessKind, bidId: number) {
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    const t = tables(kind);
    const [bid] = await this.db.instance
      .select()
      .from(t.bids)
      .where(and(eq(t.bids.id, bidId), eq(t.bids.businessId, parent.id), isNull(t.bids.deletedAt)))
      .limit(1);
    if (!bid) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (bid.status !== "PENDING") throw new AppError("این پیشنهاد قابل انصراف نیست.", 409);
    const [request] = await this.db.instance.select().from(t.requests).where(eq(t.requests.id, bid.requestId)).limit(1);
    if (!request || request.status !== "OPEN") throw new AppError("این درخواست دیگر باز نیست.", 409);

    await this.db.instance
      .update(t.bids)
      .set({ status: "WITHDRAWN" })
      .where(eq(t.bids.id, bidId));
    await this.db.instance
      .update(t.requests)
      .set({ bidCount: sql`GREATEST(0, ${t.requests.bidCount} - 1)` })
      .where(eq(t.requests.id, bid.requestId));
    return { id: bidId, withdrawn: true };
  }

  async acceptBid(userId: number, kind: BusinessKind, requestId: number, bidId: number) {
    const t = tables(kind);

    const result = await this.db.instance.transaction(async (tx) => {
      const [request] = await tx
        .select()
        .from(t.requests)
        .where(and(eq(t.requests.id, requestId), eq(t.requests.requesterUserId, userId), isNull(t.requests.deletedAt)))
        .limit(1);
      if (!request) throw new AppError(...ErrorDefinitions.Resource.NotFound);
      if (request.requestKind === "PRICE_INQUIRY") {
        throw new AppError("پذیرش پیشنهاد برای استعلام قیمت مجاز نیست.", 400);
      }
      if (isRequestDeadlinePassed(request) && request.status === "OPEN") {
        await this.markRequestsExpired(kind, [requestId]);
        throw new AppError("مهلت این درخواست به پایان رسیده است.", 409);
      }
      assertCanBidOnRequest(request);

      const [bid] = await tx
        .select()
        .from(t.bids)
        .where(
          and(
            eq(t.bids.id, bidId),
            eq(t.bids.requestId, requestId),
            eq(t.bids.status, "PENDING"),
            isNull(t.bids.deletedAt),
          ),
        )
        .limit(1);
      if (!bid) throw new AppError("پیشنهاد معتبر یافت نشد.", 404);

      const acceptedQuantity = await getAcceptedSupplyQuantity(tx, t.bids, requestId);
      const remainingQuantity = computeRemainingSupplyQuantity(request.quantity ?? 0, acceptedQuantity);
      const quoteQuantity =
        bid.availableQty != null ? Number(bid.availableQty) : remainingQuantity;

      if (quoteQuantity <= 0 || quoteQuantity > remainingQuantity) {
        throw new AppError("مقدار این پیشنهاد از مقدار باقی‌مانده درخواست بیشتر است.", 400);
      }

      const qtyString = toDecimalString(quoteQuantity)!;
      await tx
        .update(t.bids)
        .set({ status: "ACCEPTED", availableQty: qtyString })
        .where(eq(t.bids.id, bid.id));

      const totalAccepted = acceptedQuantity + quoteQuantity;
      const fulfilled = totalAccepted >= Number(request.quantity ?? 0);
      const nextRemaining = computeRemainingSupplyQuantity(request.quantity ?? 0, totalAccepted);

      await tx
        .update(t.requests)
        .set({
          acceptedBidId: bid.id,
          ...(fulfilled ? { status: "ORDERED" as const } : {}),
        })
        .where(eq(t.requests.id, requestId));

      if (fulfilled) {
        await tx
          .update(t.bids)
          .set({ status: "REJECTED" })
          .where(
            and(
              eq(t.bids.requestId, requestId),
              eq(t.bids.status, "PENDING"),
              isNull(t.bids.deletedAt),
            ),
          );
      }

      const settings = await platformSettingsServiceInstance.get("supply_marketplace");
      const mode = await supplyContractServiceInstance.resolveContractMode(
        kind,
        { requestKind: request.requestKind, bid },
        settings,
        tx,
      );
      const contractAmounts = computeContractAmounts({
        agreedPrice: bid.price,
        quantity: qtyString,
        depositAmount: bid.depositAmount,
      });
      const acceptFee = supplyContractServiceInstance.computeAcceptFee(contractAmounts.contractTotal, settings);
      const acceptedAt = new Date();
      const deliveryDueAt =
        bid.deliveryDays != null && bid.deliveryDays > 0 ? addDays(acceptedAt, bid.deliveryDays) : null;
      const orderStatus = mode === "ESCROW" ? ("PENDING_PAYMENT" as const) : ("ACCEPTED" as const);
      const contractRef = buildSupplyContractRef(kind, bid.id);

      const [orderInserted] = await tx
        .insert(t.orders)
        .values({
          contractRef,
          requestId,
          bidId: bid.id,
          businessId: bid.businessId,
          requesterUserId: userId,
          agreedPrice: bid.price,
          quantity: qtyString,
          unit: bid.unit ?? request.unit,
          mode,
          status: orderStatus,
          platformFeeAmount: toDecimalString(acceptFee) ?? "0",
          depositAmount: toDecimalString(contractAmounts.depositAmount) ?? "0",
          contractTotal:
            contractAmounts.contractTotal > 0 ? toDecimalString(contractAmounts.contractTotal) : null,
          finalDueAmount:
            contractAmounts.finalDueAmount != null ? toDecimalString(contractAmounts.finalDueAmount) : null,
          deliveryDueAt,
          acceptedAt,
        })
        .$returningId();

      return {
        request,
        bid,
        orderId: orderInserted.id,
        contractRef,
        remainingQuantity: nextRemaining,
        fulfilled,
        mode,
        orderStatus,
        paymentRequired: mode === "ESCROW",
        amounts:
          mode === "ESCROW"
            ? {
                acceptFee,
                depositAmount: contractAmounts.depositAmount,
                initialDue: acceptFee + contractAmounts.depositAmount,
                contractTotal: contractAmounts.contractTotal,
                finalDue: contractAmounts.finalDueAmount,
              }
            : null,
      };
    });

    const [owner] = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, result.bid.businessId))
      .limit(1);

    if (owner?.ownerUserId != null) {
      await notificationServiceInstance.createForUser(owner.ownerUserId, {
        type: t.notifyOrder,
        title: "سفارش جدید",
        message: result.request.title?.trim() || "یک سفارش مستقیم برای شما ثبت شد.",
        actionUrl: supplyOrderSupplierUrl(result.orderId, kind),
        metadata: { requestId, orderId: result.orderId, kind },
        webPush: true,
      });
    }

    return {
      orderId: result.orderId,
      contractRef: result.contractRef,
      requestId,
      proposalId: bidId,
      remainingQuantity: result.remainingQuantity,
      fulfilled: result.fulfilled,
      mode: result.mode,
      status: result.orderStatus,
      conversationReady: false,
      paymentRequired: result.paymentRequired,
      amounts: result.amounts,
    };
  }

  async startOrderConversation(userId: number, kind: BusinessKind, orderId: number) {
    const t = tables(kind);
    const [order] = await this.db.instance
      .select()
      .from(t.orders)
      .where(and(eq(t.orders.id, orderId), isNull(t.orders.deletedAt)))
      .limit(1);
    if (!order) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const parent = await businessServiceInstance.findParentByOwner(userId);
    const isBuyer = order.requesterUserId === userId;
    const isSupplier = parent?.id === order.businessId;
    if (!isBuyer && !isSupplier) throw new AppError(...ErrorDefinitions.Http.Forbidden);

    const [owner] = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, order.businessId))
      .limit(1);
    if (!owner?.ownerUserId) {
      throw new AppError("این فروشگاه هنوز به شماره‌ای وصل نشده و گفتگو ندارد.", 400);
    }

    const [requestRow] = await this.db.instance
      .select({ title: t.requests.title })
      .from(t.requests)
      .where(eq(t.requests.id, order.requestId))
      .limit(1);
    const title = requestRow?.title?.trim() || order.contractRef || "سفارش تأمین";

    const conversation = await conversationServiceInstance.findOrCreateSupplyConversation(
      userId,
      order.requesterUserId,
      owner.ownerUserId,
      t.conversationContext,
      orderId,
      title,
    );

    return { publicId: conversation.publicId };
  }

  async patchOrder(userId: number, kind: BusinessKind, orderId: number, data: PatchSupplyOrderSchemaType) {
    const t = tables(kind);
    const [order] = await this.db.instance
      .select()
      .from(t.orders)
      .where(and(eq(t.orders.id, orderId), isNull(t.orders.deletedAt)))
      .limit(1);
    if (!order) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const parent = await businessServiceInstance.findParentByOwner(userId);
    const isParty = order.requesterUserId === userId || parent?.id === order.businessId;
    if (!isParty) throw new AppError(...ErrorDefinitions.Http.Forbidden);

    const now = new Date();
    const mode = order.mode ?? "CONTACT_ONLY";
    const contactOpen = order.status === "ACCEPTED" || order.status === "ACTIVE";
    const held = Number(order.amountHeld ?? 0);
    const paid = Number(order.amountPaidByBuyer ?? 0);

    if (data.status === "CANCELLED") {
      if (mode === "CONTACT_ONLY") {
        if (!contactOpen) {
          throw new AppError("این سفارش قابل لغو نیست.", 409);
        }
      } else {
        // Escrow: self-serve cancel only before any money moves (Phase 3 for forfeits).
        if (order.status !== "PENDING_PAYMENT") {
          throw new AppError(
            "پس از پرداخت، لغو خودکار ممکن نیست. با پشتیبانی تماس بگیرید.",
            409,
          );
        }
        if (held > 0 || paid > 0) {
          throw new AppError(
            "برای این سفارش وجهی ثبت شده؛ لغو از این مسیر ممکن نیست.",
            409,
          );
        }
      }

      await this.db.instance
        .update(t.orders)
        .set({
          status: "CANCELLED",
          cancelledAt: now,
          cancelReason: data.cancelReason?.trim() || null,
        })
        .where(eq(t.orders.id, orderId));
    } else {
      // COMPLETED — contact-only soft complete only (escrow settles in Phase 3).
      if (mode !== "CONTACT_ONLY") {
        throw new AppError("اتمام سفارش پرداخت امن از این مسیر ممکن نیست.", 409);
      }
      if (!contactOpen) {
        throw new AppError("این سفارش قابل تکمیل نیست.", 409);
      }

      await this.db.instance
        .update(t.orders)
        .set({
          status: "COMPLETED",
          completedAt: now,
        })
        .where(eq(t.orders.id, orderId));
    }

    const [updated] = await this.db.instance.select().from(t.orders).where(eq(t.orders.id, orderId)).limit(1);

    const [requestRow] = await this.db.instance
      .select({ title: t.requests.title })
      .from(t.requests)
      .where(eq(t.requests.id, order.requestId))
      .limit(1);
    const requestTitle = requestRow?.title?.trim() || order.contractRef || `سفارش #${orderId}`;

    const actedByBuyer = order.requesterUserId === userId;
    const [supplier] = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, order.businessId))
      .limit(1);

    if (data.status === "CANCELLED") {
      if (actedByBuyer && supplier?.ownerUserId && supplier.ownerUserId !== userId) {
        await notificationServiceInstance.createForUser(supplier.ownerUserId, {
          type: t.notifyOrder,
          title: "لغو سفارش توسط خریدار",
          message: requestTitle,
          actionUrl: supplyOrderSupplierUrl(orderId, kind),
          metadata: { requestId: order.requestId, orderId, kind, status: "CANCELLED" },
        });
      } else if (!actedByBuyer && order.requesterUserId !== userId) {
        await notificationServiceInstance.createForUser(order.requesterUserId, {
          type: t.notifyOrder,
          title: "لغو سفارش توسط تأمین‌کننده",
          message: requestTitle,
          actionUrl: supplyOrderBuyerUrl(orderId, kind),
          metadata: { requestId: order.requestId, orderId, kind, status: "CANCELLED" },
        });
      }
    } else if (data.status === "COMPLETED") {
      if (actedByBuyer && supplier?.ownerUserId && supplier.ownerUserId !== userId) {
        await notificationServiceInstance.createForUser(supplier.ownerUserId, {
          type: t.notifyOrder,
          title: "تکمیل سفارش",
          message: requestTitle,
          actionUrl: supplyOrderSupplierUrl(orderId, kind),
          metadata: { requestId: order.requestId, orderId, kind, status: "COMPLETED" },
        });
      } else if (!actedByBuyer && order.requesterUserId !== userId) {
        await notificationServiceInstance.createForUser(order.requesterUserId, {
          type: t.notifyOrder,
          title: "تکمیل سفارش",
          message: requestTitle,
          actionUrl: supplyOrderBuyerUrl(orderId, kind),
          metadata: { requestId: order.requestId, orderId, kind, status: "COMPLETED" },
        });
      }
    }

    return updated;
  }

  async listMyOrders(userId: number, kind: BusinessKind, query: SupplyOrdersMineQuerySchemaType) {
    const t = tables(kind);
    const child = childBusinessProfileTable(kind);
    const requesterUsers = alias(users, "order_requester_users");
    const ownerUsers = alias(users, "order_owner_users");
    const { page, limit, role } = query;

    let where;
    if (role === "supplier") {
      const parent = await businessServiceInstance.findParentByOwner(userId);
      if (!parent) {
        return { data: [], pagination: buildPagePagination(page, limit, 0) };
      }
      where = and(eq(t.orders.businessId, parent.id), isNull(t.orders.deletedAt));
    } else {
      where = and(eq(t.orders.requesterUserId, userId), isNull(t.orders.deletedAt));
    }

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: t.orders.id,
          contractRef: t.orders.contractRef,
          requestId: t.orders.requestId,
          bidId: t.orders.bidId,
          businessId: t.orders.businessId,
          requesterUserId: t.orders.requesterUserId,
          agreedPrice: t.orders.agreedPrice,
          quantity: t.orders.quantity,
          unit: t.orders.unit,
          mode: t.orders.mode,
          status: t.orders.status,
          depositAmount: t.orders.depositAmount,
          contractTotal: t.orders.contractTotal,
          finalDueAmount: t.orders.finalDueAmount,
          platformFeeAmount: t.orders.platformFeeAmount,
          amountPaidByBuyer: t.orders.amountPaidByBuyer,
          amountHeld: t.orders.amountHeld,
          createdAt: t.orders.createdAt,
          updatedAt: t.orders.updatedAt,
          requestTitle: t.requests.title,
          businessName: child.name,
          businessSlug: businessProfiles.slug,
          businessContactPhone: businessProfiles.contactPhone,
          requesterPhone: requesterUsers.phone,
          requesterFirstName: requesterUsers.firstName,
          requesterLastName: requesterUsers.lastName,
          ownerPhone: ownerUsers.phone,
        })
        .from(t.orders)
        .innerJoin(t.requests, eq(t.requests.id, t.orders.requestId))
        .innerJoin(businessProfiles, eq(businessProfiles.id, t.orders.businessId))
        .leftJoin(child, eq(child.businessId, businessProfiles.id))
        .innerJoin(requesterUsers, eq(requesterUsers.id, t.orders.requesterUserId))
        .leftJoin(ownerUsers, eq(ownerUsers.id, businessProfiles.ownerUserId))
        .where(where)
        .orderBy(desc(t.orders.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(t.orders).where(where),
    ]);

    const conversationByOrderId = await conversationServiceInstance.findSupplyConversationPublicIds(
      t.conversationContext,
      rows.map((row) => row.id),
    );

    return {
      data: rows.map((row) => {
        const revealPhones = row.status !== "CANCELLED";
        const supplierPhone =
          row.businessContactPhone?.trim() || row.ownerPhone?.trim() || null;
        const buyerPhone = row.requesterPhone?.trim() || null;
        const buyerName = [row.requesterFirstName, row.requesterLastName]
          .map((part) => part?.trim())
          .filter(Boolean)
          .join(" ");

        return {
          id: row.id,
          contractRef: row.contractRef,
          conversationPublicId: conversationByOrderId.get(row.id) ?? null,
          requestId: row.requestId,
          bidId: row.bidId,
          proposalId: row.bidId,
          businessId: row.businessId,
          requesterUserId: row.requesterUserId,
          agreedPrice: row.agreedPrice,
          quantity: row.quantity,
          unit: row.unit,
          mode: row.mode,
          status: row.status,
          depositAmount: row.depositAmount,
          contractTotal: row.contractTotal,
          finalDueAmount: row.finalDueAmount,
          platformFeeAmount: row.platformFeeAmount,
          amountPaidByBuyer: row.amountPaidByBuyer,
          amountHeld: row.amountHeld,
          requestTitle: row.requestTitle,
          business: {
            id: row.businessId,
            name: row.businessName,
            slug: row.businessSlug ?? undefined,
            contactPhone: revealPhones ? supplierPhone : null,
          },
          requester: {
            id: row.requesterUserId,
            name: buyerName || null,
            phone: revealPhones ? buyerPhone : null,
          },
          role: role === "supplier" ? ("SUPPLIER" as const) : ("BUYER" as const),
          businessKind: kind,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async adminList(kind: BusinessKind, query: AdminSupplyRequestListQuerySchemaType) {
    const t = tables(kind);
    const { page, limit, status, approvalStatus } = query;
    const needle = query.search?.trim();
    const where = and(
      isNull(t.requests.deletedAt),
      status ? eq(t.requests.status, status) : undefined,
      approvalStatus
        ? and(
            eq(t.requests.approvalStatus, approvalStatus),
            approvalStatus === "PENDING" ? eq(t.requests.status, "PENDING_ADMIN") : undefined,
          )
        : eq(t.requests.visibility, "OPEN"),
      needle
        ? or(
            persianContainsWhere(
              [t.requests.title, t.requests.productType, users.firstName, users.lastName],
              needle,
            ),
            like(users.phone, `%${needle}%`),
          )
        : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          request: t.requests,
          userFirstName: users.firstName,
          userLastName: users.lastName,
          userPhone: users.phone,
        })
        .from(t.requests)
        .leftJoin(users, eq(users.id, t.requests.requesterUserId))
        .where(where)
        .orderBy(desc(t.requests.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(t.requests)
        .leftJoin(users, eq(users.id, t.requests.requesterUserId))
        .where(where),
    ]);

    const mapped = rows.map((row) => ({
      ...row.request,
      userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
      userPhone: row.userPhone ?? null,
    }));
    const withFulfillment = await this.withFulfillmentQuantities(kind, mapped);
    const withCounts = await this.withProposalCounts(kind, withFulfillment);
    const enriched = await this.enrichRequestRows(kind, withCounts);

    return { data: enriched, pagination: buildPagePagination(page, limit, total) };
  }

  async adminGet(kind: BusinessKind, id: number) {
    const t = tables(kind);
    const [row] = await this.db.instance
      .select({
        request: t.requests,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        userPhone: users.phone,
      })
      .from(t.requests)
      .leftJoin(users, eq(users.id, t.requests.requesterUserId))
      .where(and(eq(t.requests.id, id), isNull(t.requests.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const [withFulfillment] = await this.withFulfillmentQuantities(kind, [row.request]);
    const [withCounts] = await this.withProposalCounts(kind, [withFulfillment ?? row.request]);
    const [enriched] = await this.enrichRequestRows(kind, [withCounts ?? withFulfillment ?? row.request]);

    const rawBids = await this.db.instance
      .select()
      .from(t.bids)
      .where(and(eq(t.bids.requestId, id), isNull(t.bids.deletedAt)))
      .orderBy(desc(t.bids.createdAt));
    const bids = await this.enrichBids(kind, rawBids);

    return {
      ...(enriched ?? withCounts ?? withFulfillment ?? row.request),
      userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
      userPhone: row.userPhone ?? null,
      proposals: bids,
      bids,
    };
  }

  async adminReview(kind: BusinessKind, id: number, data: AdminSupplyRequestReviewSchemaType) {
    const t = tables(kind);
    const [row] = await this.db.instance
      .select()
      .from(t.requests)
      .where(and(eq(t.requests.id, id), eq(t.requests.visibility, "OPEN"), eq(t.requests.status, "PENDING_ADMIN")))
      .limit(1);
    if (!row) throw new AppError("این درخواست در صف بررسی نیست.", 409);

    if (data.action === "REJECT") {
      await this.db.instance
        .update(t.requests)
        .set({ status: "CANCELLED", approvalStatus: "REJECTED" })
        .where(eq(t.requests.id, id));
      await notificationServiceInstance.createForUser(row.requesterUserId, {
        type: t.notifyRequest,
        title: "درخواست تامین رد شد",
        message: data.reason ?? row.title,
        actionUrl: supplyRequestBuyerUrl(id, kind),
        metadata: { requestId: id, kind },
      });
      return { id, rejected: true };
    }

    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const approvedAt = new Date();
    const waves = computeWaveOpensAt(approvedAt, settings.waves);
    const shiftedDeadline = shiftRequestDeadlineFromApproval({
      createdAt: row.createdAt,
      deadlineAt: row.deadlineAt,
      expiresAt: row.expiresAt,
      approvedAt,
    });
    await this.db.instance
      .update(t.requests)
      .set({
        status: "OPEN",
        approvalStatus: "APPROVED",
        ownerUnread: true,
        deadlineAt: shiftedDeadline,
        expiresAt: shiftedDeadline,
        waveGoldOpensAt: waves.gold,
        waveGreenOpensAt: waves.green,
        waveBaseOpensAt: waves.base,
      })
      .where(eq(t.requests.id, id));

    const [approvedRow] = await this.db.instance.select().from(t.requests).where(eq(t.requests.id, id)).limit(1);
    if (approvedRow) {
      await this.notifyMatchedSuppliersForRequest(
        kind,
        approvedRow as RequestMatchRow & { title?: string },
        "درخواست تامین باز",
      );
    }

    return { id, approved: true };
  }

  async expireOpenRequests() {
    const now = new Date();
    let expired = 0;
    for (const kind of GOODS_BUSINESS_KINDS) {
      const t = tables(kind);
      const due = await this.db.instance
        .select({ id: t.requests.id })
        .from(t.requests)
        .where(
          and(
            inArray(t.requests.status, ["OPEN", "PENDING_ADMIN"]),
            isNull(t.requests.deletedAt),
            or(
              and(isNotNull(t.requests.expiresAt), lte(t.requests.expiresAt, now)),
              and(isNotNull(t.requests.deadlineAt), lte(t.requests.deadlineAt, now)),
            ),
          ),
        );
      if (due.length === 0) continue;
      const ids = due.map((r) => r.id);
      await this.markRequestsExpired(kind, ids);
      expired += ids.length;
    }
    return { expired };
  }

  private async markRequestsExpired(kind: BusinessKind, ids: number[]) {
    if (ids.length === 0) return;
    const t = tables(kind);
    await this.db.instance
      .update(t.requests)
      .set({ status: "EXPIRED" })
      .where(
        and(
          inArray(t.requests.id, ids),
          inArray(t.requests.status, ["OPEN", "PENDING_ADMIN"]),
          isNull(t.requests.deletedAt),
        ),
      );
    await this.db.instance
      .update(t.bids)
      .set({ status: "REJECTED" })
      .where(and(inArray(t.bids.requestId, ids), eq(t.bids.status, "PENDING"), isNull(t.bids.deletedAt)));
  }

  private async markRequestsFulfilled(kind: BusinessKind, ids: number[]) {
    if (ids.length === 0) return;
    const t = tables(kind);
    await this.db.instance
      .update(t.requests)
      .set({ status: "ORDERED" })
      .where(and(inArray(t.requests.id, ids), eq(t.requests.status, "OPEN"), isNull(t.requests.deletedAt)));
    await this.db.instance
      .update(t.bids)
      .set({ status: "REJECTED" })
      .where(and(inArray(t.bids.requestId, ids), eq(t.bids.status, "PENDING"), isNull(t.bids.deletedAt)));
  }

  /**
   * Keep list/detail statuses accurate without waiting for the cron:
   * - past deadline → EXPIRED (reject pending bids)
   * - fully filled RFP still OPEN → ORDERED (reject leftover pending bids)
   */
  private async syncRequestLifecycle<
    T extends {
      id: number;
      status: string;
      requestKind: string;
      quantity?: string | number | null;
      expiresAt?: Date | string | null;
      deadlineAt?: Date | string | null;
    },
  >(kind: BusinessKind, rows: T[]): Promise<T[]> {
    if (rows.length === 0) return rows;

    const now = new Date();
    const expireIds = rows
      .filter(
        (row) =>
          (row.status === "OPEN" || row.status === "PENDING_ADMIN") &&
          isRequestDeadlinePassed(row, now),
      )
      .map((row) => row.id);

    if (expireIds.length > 0) {
      await this.markRequestsExpired(kind, expireIds);
    }

    const openRfpIds = rows
      .filter(
        (row) =>
          row.requestKind !== "PRICE_INQUIRY" &&
          row.status === "OPEN" &&
          !expireIds.includes(row.id),
      )
      .map((row) => row.id);

    const fulfilledIds: number[] = [];
    if (openRfpIds.length > 0) {
      const t = tables(kind);
      const acceptedByRequest = await fetchAcceptedSupplyQuantitiesByRequestId(
        this.db.instance,
        t.bids,
        openRfpIds,
      );
      for (const row of rows) {
        if (!openRfpIds.includes(row.id)) continue;
        const accepted = acceptedByRequest.get(row.id) ?? 0;
        const remaining = computeRemainingSupplyQuantity(row.quantity ?? 0, accepted);
        if (Number(row.quantity ?? 0) > 0 && remaining <= 0) {
          fulfilledIds.push(row.id);
        }
      }
      if (fulfilledIds.length > 0) {
        await this.markRequestsFulfilled(kind, fulfilledIds);
      }
    }

    if (expireIds.length === 0 && fulfilledIds.length === 0) return rows;

    const expireSet = new Set(expireIds);
    const fulfilledSet = new Set(fulfilledIds);
    return rows.map((row) => {
      if (expireSet.has(row.id)) return { ...row, status: "EXPIRED" };
      if (fulfilledSet.has(row.id)) return { ...row, status: "ORDERED" };
      return row;
    });
  }

  /**
   * Price inquiries that already have a reply should show as answered (CLOSED).
   * Persists the fix for older rows that stayed OPEN after a bid.
   */
  private async syncAnsweredPriceInquiries<T extends { id: number; requestKind: string; status: string }>(
    kind: BusinessKind,
    rows: T[],
  ): Promise<T[]> {
    const openInquiryIds = rows
      .filter((row) => row.requestKind === "PRICE_INQUIRY" && row.status === "OPEN")
      .map((row) => row.id);
    if (openInquiryIds.length === 0) return rows;

    const t = tables(kind);
    const answered = await this.db.instance
      .selectDistinct({ requestId: t.bids.requestId })
      .from(t.bids)
      .where(and(inArray(t.bids.requestId, openInquiryIds), isNull(t.bids.deletedAt)));
    if (answered.length === 0) return rows;

    const answeredIds = answered.map((row) => row.requestId);
    await this.db.instance
      .update(t.requests)
      .set({ status: "CLOSED" })
      .where(and(inArray(t.requests.id, answeredIds), eq(t.requests.status, "OPEN")));

    const answeredSet = new Set(answeredIds);
    return rows.map((row) =>
      answeredSet.has(row.id) ? ({ ...row, status: "CLOSED" } as T) : row,
    );
  }

  /** Attach listing title/cover + target business name for cards and detail. */
  private async enrichRequestRows<
    T extends {
      listingId?: number | null;
      targetBusinessId?: number | null;
      referenceImagePath?: string | null;
      title?: string;
      cityId?: number | null;
    },
  >(kind: BusinessKind, rows: T[]) {
    if (rows.length === 0) return [];

    const t = tables(kind);
    const child = childBusinessProfileTable(kind);
    const listingIds = [
      ...new Set(rows.map((row) => row.listingId).filter((id): id is number => id != null && id > 0)),
    ];
    const businessIds = [
      ...new Set(
        rows.map((row) => row.targetBusinessId).filter((id): id is number => id != null && id > 0),
      ),
    ];
    const cityIds = [
      ...new Set(rows.map((row) => row.cityId).filter((id): id is number => id != null && id > 0)),
    ];

    const [listings, mediaRows, businesses, cityRows] = await Promise.all([
      listingIds.length === 0
        ? Promise.resolve([] as Array<{ id: number; title: string; unit: string | null }>)
        : this.db.instance
            .select({
              id: t.listings.id,
              title: t.listings.title,
              unit: t.listings.unit,
            })
            .from(t.listings)
            .where(inArray(t.listings.id, listingIds)),
      listingIds.length === 0
        ? Promise.resolve([] as Array<{ listingId: number; filePath: string; sortOrder: number }>)
        : this.db.instance
            .select({
              listingId: t.listingMedia.listingId,
              filePath: t.listingMedia.filePath,
              sortOrder: t.listingMedia.sortOrder,
            })
            .from(t.listingMedia)
            .where(and(inArray(t.listingMedia.listingId, listingIds), isNull(t.listingMedia.deletedAt)))
            .orderBy(asc(t.listingMedia.sortOrder)),
      businessIds.length === 0
        ? Promise.resolve([] as Array<{ id: number; name: string | null; slug: string | null }>)
        : this.db.instance
            .select({
              id: businessProfiles.id,
              name: child.name,
              slug: businessProfiles.slug,
            })
            .from(businessProfiles)
            .leftJoin(child, eq(child.businessId, businessProfiles.id))
            .where(inArray(businessProfiles.id, businessIds)),
      cityIds.length === 0
        ? Promise.resolve([] as Array<{ id: number; name: string; provinceName: string | null }>)
        : this.db.instance
            .select({
              id: cities.id,
              name: cities.name,
              provinceName: provinces.name,
            })
            .from(cities)
            .leftJoin(provinces, eq(provinces.id, cities.provinceId))
            .where(inArray(cities.id, cityIds)),
    ]);

    const listingById = new Map(listings.map((row) => [row.id, row]));
    const coverByListing = new Map<number, string>();
    for (const media of mediaRows) {
      if (!coverByListing.has(media.listingId)) {
        coverByListing.set(media.listingId, media.filePath);
      }
    }
    const businessById = new Map(businesses.map((row) => [row.id, row]));
    const cityById = new Map(cityRows.map((row) => [row.id, row]));

    return rows.map((row) => {
      const listing = row.listingId != null ? listingById.get(row.listingId) : undefined;
      const coverPath = row.listingId != null ? coverByListing.get(row.listingId) ?? null : null;
      const business =
        row.targetBusinessId != null ? businessById.get(row.targetBusinessId) : undefined;
      const city = row.cityId != null ? cityById.get(row.cityId) : undefined;

      return {
        ...row,
        title: listing?.title ?? row.title,
        referenceImagePath: row.referenceImagePath ?? null,
        cityName: city?.name ?? null,
        provinceName: city?.provinceName ?? null,
        locationLabel: city ? `${city.name}${city.provinceName ? ` - ${city.provinceName}` : ""}` : null,
        supplierProductId: row.listingId ?? null,
        supplierProduct: listing
          ? {
              id: listing.id,
              title: listing.title,
              unit: listing.unit,
              coverImagePath: coverPath,
            }
          : null,
        targetBusiness: business
          ? {
              id: business.id,
              name: business.name?.trim() || "کسب‌وکار",
              slug: business.slug,
            }
          : null,
      };
    });
  }

  private async enrichBids<T extends { id: number; businessId: number; deliveryKind?: string | null }>(
    kind: BusinessKind,
    bids: T[],
  ) {
    if (bids.length === 0) return [];
    const t = tables(kind);
    const child = childBusinessProfileTable(kind);
    const businessIds = [...new Set(bids.map((bid) => bid.businessId))];
    const bidIds = bids.map((bid) => bid.id);

    const [businesses, mediaRows] = await Promise.all([
      this.db.instance
        .select({
          id: businessProfiles.id,
          name: child.name,
          slug: businessProfiles.slug,
        })
        .from(businessProfiles)
        .leftJoin(child, eq(child.businessId, businessProfiles.id))
        .where(inArray(businessProfiles.id, businessIds)),
      this.db.instance
        .select({
          id: t.bidMedia.id,
          bidId: t.bidMedia.bidId,
          filePath: t.bidMedia.filePath,
          sortOrder: t.bidMedia.sortOrder,
        })
        .from(t.bidMedia)
        .where(and(inArray(t.bidMedia.bidId, bidIds), isNull(t.bidMedia.deletedAt)))
        .orderBy(asc(t.bidMedia.sortOrder)),
    ]);

    const byId = new Map(businesses.map((row) => [row.id, row]));
    const mediaByBid = new Map<number, Array<{ id: number; filePath: string; sortOrder: number }>>();
    for (const row of mediaRows) {
      const list = mediaByBid.get(row.bidId) ?? [];
      list.push(row);
      mediaByBid.set(row.bidId, list);
    }

    return bids.map((bid) => {
      const business = byId.get(bid.businessId);
      const media = mediaByBid.get(bid.id) ?? [];
      const deliveryKind = bid.deliveryKind ?? null;
      return {
        ...bid,
        media,
        imagePaths: media.map((item) => item.filePath),
        deliveryKindLabel:
          deliveryKind && deliveryKind in SUPPLY_DELIVERY_KIND_LABELS
            ? SUPPLY_DELIVERY_KIND_LABELS[deliveryKind as SupplyDeliveryKind]
            : null,
        business: business
          ? { id: business.id, name: business.name?.trim() || "کسب‌وکار", slug: business.slug }
          : null,
      };
    });
  }

  /** Attach bid counts so list badges can show answered without loading full bid rows. */
  private async withProposalCounts<T extends { id: number }>(
    kind: BusinessKind,
    rows: T[],
  ): Promise<Array<T & { proposalsCount: number }>> {
    if (rows.length === 0) return [];
    const t = tables(kind);
    const ids = rows.map((row) => row.id);
    const counts = await this.db.instance
      .select({ requestId: t.bids.requestId, total: count() })
      .from(t.bids)
      .where(and(inArray(t.bids.requestId, ids), isNull(t.bids.deletedAt)))
      .groupBy(t.bids.requestId);
    const byId = new Map(counts.map((row) => [row.requestId, Number(row.total)]));
    return rows.map((row) => ({
      ...row,
      proposalsCount: byId.get(row.id) ?? 0,
    }));
  }

  /** Whether the viewing supplier already has an open pending bid on each request. */
  private async withMyPendingBidFlags<T extends { id: number }>(
    kind: BusinessKind,
    businessId: number,
    rows: T[],
  ): Promise<Array<T & { hasMyPendingBid: boolean }>> {
    if (rows.length === 0) return [];
    const t = tables(kind);
    const ids = rows.map((row) => row.id);
    const pending = await this.db.instance
      .select({ requestId: t.bids.requestId })
      .from(t.bids)
      .where(
        and(
          inArray(t.bids.requestId, ids),
          eq(t.bids.businessId, businessId),
          eq(t.bids.status, "PENDING"),
          isNull(t.bids.deletedAt),
        ),
      );
    const pendingIds = new Set(pending.map((row) => row.requestId));
    return rows.map((row) => ({
      ...row,
      hasMyPendingBid: pendingIds.has(row.id),
    }));
  }

  /** Remaining qty = total − Σ(ACCEPTED bid availableQty), same as Meydan preorders. */
  private async withFulfillmentQuantities<
    T extends { id: number; quantity?: string | number | null },
  >(kind: BusinessKind, rows: T[]): Promise<Array<T & { acceptedQuantity: string; remainingQuantity: string }>> {
    if (rows.length === 0) return [];
    const t = tables(kind);
    const acceptedByRequest = await fetchAcceptedSupplyQuantitiesByRequestId(
      this.db.instance,
      t.bids,
      rows.map((row) => row.id),
    );

    return rows.map((row) => {
      const acceptedQuantity = acceptedByRequest.get(row.id) ?? 0;
      const remainingQuantity = computeRemainingSupplyQuantity(row.quantity ?? 0, acceptedQuantity);
      return {
        ...row,
        acceptedQuantity: String(acceptedQuantity),
        remainingQuantity: String(remainingQuantity),
      };
    });
  }

  private async visibleBids(
    kind: BusinessKind,
    request: { id: number; requesterUserId: number },
    userId: number,
    businessId: number | null,
  ) {
    const t = tables(kind);
    const isRequester = request.requesterUserId === userId;
    const where = and(
      eq(t.bids.requestId, request.id),
      isNull(t.bids.deletedAt),
      isRequester ? undefined : businessId ? eq(t.bids.businessId, businessId) : sql`1 = 0`,
    );
    return this.db.instance.select().from(t.bids).where(where).orderBy(desc(t.bids.createdAt));
  }

  private async countRequesterUnread(kind: BusinessKind, userId: number) {
    const t = tables(kind);
    const [row] = await this.db.instance
      .select({ total: count() })
      .from(t.requests)
      .where(
        and(
          eq(t.requests.requestKind, "PRICE_INQUIRY"),
          eq(t.requests.requesterUserId, userId),
          eq(t.requests.requesterUnread, true),
          isNull(t.requests.deletedAt),
          isNull(t.requests.requesterDeletedAt),
        ),
      );
    return Number(row?.total ?? 0);
  }

  private async countOwnerUnread(kind: BusinessKind, businessId: number) {
    const t = tables(kind);
    const [row] = await this.db.instance
      .select({ total: count() })
      .from(t.requests)
      .where(
        and(
          eq(t.requests.requestKind, "PRICE_INQUIRY"),
          eq(t.requests.targetBusinessId, businessId),
          eq(t.requests.ownerUnread, true),
          isNull(t.requests.deletedAt),
          isNull(t.requests.ownerDeletedAt),
        ),
      );
    return Number(row?.total ?? 0);
  }

  private async markPriceInquiryRead(
    kind: BusinessKind,
    request: {
      id: number;
      requesterUserId: number;
      targetBusinessId: number | null;
      requesterUnread: boolean;
      ownerUnread: boolean;
    },
    userId: number,
    ownedBusinessId: number | null,
  ) {
    const t = tables(kind);
    if (request.requesterUserId === userId && request.requesterUnread) {
      await this.db.instance
        .update(t.requests)
        .set({ requesterUnread: false })
        .where(eq(t.requests.id, request.id));
      return;
    }

    if (
      ownedBusinessId != null &&
      request.targetBusinessId === ownedBusinessId &&
      request.ownerUnread
    ) {
      await this.db.instance
        .update(t.requests)
        .set({ ownerUnread: false })
        .where(eq(t.requests.id, request.id));
    }
  }

  private async requireActiveListing(kind: BusinessKind, listingId: number) {
    const t = tables(kind);
    const [row] = await this.db.instance
      .select()
      .from(t.listings)
      .where(
        and(
          eq(t.listings.id, listingId),
          eq(t.listings.status, "ACTIVE"),
          eq(t.listings.approvalStatus, "APPROVED"),
          isNull(t.listings.deletedAt),
        ),
      )
      .limit(1);
    if (row) return row;

    for (const otherKind of GOODS_BUSINESS_KINDS) {
      if (otherKind === kind) continue;
      const other = tables(otherKind);
      const [cross] = await this.db.instance
        .select({ id: other.listings.id })
        .from(other.listings)
        .where(and(eq(other.listings.id, listingId), isNull(other.listings.deletedAt)))
        .limit(1);
      if (cross) throw new AppError("این محصول در این فهرست نیست.", 400);
    }
    throw new AppError("محصول یافت نشد.", 404);
  }

  private async notifyBusinessOwner(
    kind: BusinessKind,
    businessId: number,
    type: SupplyNotifyRequestType,
    title: string,
    message: string,
    requestId: number,
  ) {
    const [biz] = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, businessId))
      .limit(1);
    if (!biz?.ownerUserId) return;
    await notificationServiceInstance.createForUser(biz.ownerUserId, {
      type,
      title,
      message,
      actionUrl: supplyRequestSupplierUrl(requestId, kind, { tab: "requests" }),
      metadata: { requestId, kind, businessId },
      webPush: true,
    });
    await requestAlertSmsServiceInstance.notifyUsers([biz.ownerUserId], {
      kind: "supply",
      title: message,
      requestId,
    });
  }

  private async activeChildOwnerIds(kind: BusinessKind) {
    const child = childBusinessProfileTable(kind);
    const rows = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .innerJoin(child, eq(child.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(child.status, "ACTIVE"),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
        ),
      );
    return [...new Set(rows.map((r) => r.ownerUserId))];
  }

  private async requireDeliveryCity(cityId: number) {
    const city = await locationServiceInstance.resolveCity(this.db.instance, cityId);
    if (!city) throw new AppError("محل تحویل انتخاب‌شده معتبر نیست.", 400);
    return city;
  }

  private async loadCityProvinceMap(cityIds: number[]) {
    const map = new Map<number, number>();
    if (cityIds.length === 0) return map;
    const rows = await this.db.instance
      .select({ id: cities.id, provinceId: cities.provinceId })
      .from(cities)
      .where(inArray(cities.id, cityIds));
    for (const row of rows) {
      map.set(row.id, row.provinceId);
    }
    return map;
  }

  /** Re-notify matched suppliers (admin approve or Quick/Pin upgrade). */
  async notifyMatchedSuppliersForRequest(
    kind: BusinessKind,
    request: RequestMatchRow & { title?: string },
    title: string,
  ) {
    const t = tables(kind);
    const ownerIds = await this.matchedSupplierOwnerIds(kind, request);
    const actionUrl = supplyRequestSupplierUrl(request.id, kind, { tab: "requests" });
    await Promise.all(
      ownerIds.map((ownerUserId) =>
        notificationServiceInstance.createForUser(ownerUserId, {
          type: t.notifyRequest,
          title,
          message: request.title ?? title,
          actionUrl,
          metadata: { requestId: request.id, kind },
        }),
      ),
    );
    await requestAlertSmsServiceInstance.notifyUsers(ownerIds, {
      kind: "supply",
      title: request.title?.trim() || title,
      requestId: request.id,
    });
  }

  /** Suppliers whose inbox would include this OPEN request at approval time (gold wave). */
  private async matchedSupplierOwnerIds(kind: BusinessKind, request: RequestMatchRow, now = new Date()) {
    const child = childBusinessProfileTable(kind);
    const cityProvinceById = await this.loadCityProvinceMap(request.cityId != null ? [request.cityId] : []);
    const settings = await platformSettingsServiceInstance.get("supply_marketplace");
    const waveOptions = { enabled: settings.waves.enabled };
    const rows = await this.db.instance
      .select({
        businessId: businessProfiles.id,
        ownerUserId: businessProfiles.ownerUserId,
        trustLevel: businessProfiles.trustLevel,
        activityCategories: child.activityCategories,
        coverageProvinceIds: child.coverageProvinceIds,
        coverageNationwide: child.coverageNationwide,
        coverageExport: child.coverageExport,
        cityId: child.cityId,
        provinceId: child.provinceId,
      })
      .from(businessProfiles)
      .innerJoin(child, eq(child.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(child.status, "ACTIVE"),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
        ),
      );

    const ownerIds = new Set<number>();
    for (const row of rows) {
      const supplier = buildSupplierMatchProfile({
        businessId: row.businessId,
        trustLevel: row.trustLevel ?? 1,
        activityCategories: row.activityCategories,
        coverageProvinceIds: row.coverageProvinceIds,
        coverageNationwide: row.coverageNationwide,
        coverageExport: row.coverageExport,
        cityId: row.cityId,
        provinceId: row.provinceId,
      });
      if (
        row.ownerUserId != null &&
        isSupplierInboxMatch(request, supplier, cityProvinceById, now, waveOptions)
      ) {
        ownerIds.add(row.ownerUserId);
      }
    }
    return [...ownerIds];
  }
}

export const supplyRequestServiceInstance = new SupplyRequestService(dbServiceInstance);
