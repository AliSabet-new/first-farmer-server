import { and, asc, count, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";

import {
  businessProfiles,
  inputsBusinessProfiles,
  inputsSupplyBids,
  inputsSupplierListings,
  inputsSupplierListingMedia,
  inputsSupplyOrders,
  inputsSupplyRequests,
  productBusinessProfiles,
  productSupplyBids,
  productSupplierListings,
  productSupplierListingMedia,
  productSupplyOrders,
  productSupplyRequests,
} from "@/config";
import { ErrorDefinitions, patchPayload, toDecimalString } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { UploadedFileDetails } from "@/common/types/express";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import type { BusinessKind } from "@/config/schema/enums";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { conversationServiceInstance } from "@modules/conversation";
import { businessServiceInstance } from "@modules/business/business.service";
import {
  assertBidUnit,
  assertNotSelfDeal,
  assertOpenForBid,
  resolveRequestDeadline,
} from "@modules/supply/supply.utils";
import type {
  AdminSupplyRequestListQuerySchemaType,
  AdminSupplyRequestReviewSchemaType,
  CreatePriceInquirySchemaType,
  CreateSupplyBidSchemaType,
  CreateSupplyRequestSchemaType,
  PatchSupplyOrderSchemaType,
  SupplyMineQuerySchemaType,
  UpdateSupplyBidSchemaType,
} from "@modules/supply/supply-request.dto";

type RequestTable = typeof productSupplyRequests | typeof inputsSupplyRequests;
type BidTable = typeof productSupplyBids | typeof inputsSupplyBids;
type OrderTable = typeof productSupplyOrders | typeof inputsSupplyOrders;
type ListingTable = typeof productSupplierListings | typeof inputsSupplierListings;
type ListingMediaTable = typeof productSupplierListingMedia | typeof inputsSupplierListingMedia;

function mysqlAffectedRows(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  if (!header || typeof header !== "object") return 0;
  const row = header as { affectedRows?: number; rowsAffected?: number };
  return Number(row.affectedRows ?? row.rowsAffected ?? 0);
}

function tables(kind: BusinessKind): {
  requests: RequestTable;
  bids: BidTable;
  orders: OrderTable;
  listings: ListingTable;
  listingMedia: ListingMediaTable;
  notifyRequest: "PRODUCT_SUPPLY_REQUEST" | "INPUTS_SUPPLY_REQUEST";
  notifyBid: "PRODUCT_SUPPLY_BID" | "INPUTS_SUPPLY_BID";
  notifyOrder: "PRODUCT_SUPPLY_ORDER" | "INPUTS_SUPPLY_ORDER";
  conversationContext: "PRODUCT_SUPPLY" | "INPUTS_SUPPLY";
} {
  if (kind === "PRODUCT") {
    return {
      requests: productSupplyRequests,
      bids: productSupplyBids,
      orders: productSupplyOrders,
      listings: productSupplierListings,
      listingMedia: productSupplierListingMedia,
      notifyRequest: "PRODUCT_SUPPLY_REQUEST",
      notifyBid: "PRODUCT_SUPPLY_BID",
      notifyOrder: "PRODUCT_SUPPLY_ORDER",
      conversationContext: "PRODUCT_SUPPLY",
    };
  }
  return {
    requests: inputsSupplyRequests,
    bids: inputsSupplyBids,
    orders: inputsSupplyOrders,
    listings: inputsSupplierListings,
    listingMedia: inputsSupplierListingMedia,
    notifyRequest: "INPUTS_SUPPLY_REQUEST",
    notifyBid: "INPUTS_SUPPLY_BID",
    notifyOrder: "INPUTS_SUPPLY_ORDER",
    conversationContext: "INPUTS_SUPPLY",
  };
}

const toStoredPublicPath = (raw?: string | null) => {
  if (!raw) return null;
  return toPublicStoragePath(raw)?.replace(/^\//, "") ?? raw.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
};

export class SupplyRequestService {
  constructor(private readonly db: DBService) {}

  async createRequest(userId: number, kind: BusinessKind, data: CreateSupplyRequestSchemaType) {
    const t = tables(kind);
    let targetBusinessId = data.targetBusinessId ?? null;
    let listingId = data.listingId ?? null;
    let unit = data.unit ?? null;

    if (listingId != null) {
      const listing = await this.requireActiveListing(kind, listingId);
      targetBusinessId = listing.businessId;
      unit = unit ?? listing.unit;
    }

    if (data.visibility === "DIRECT") {
      if (targetBusinessId == null) throw new AppError("کسب‌وکار مقصد الزامی است.", 400);
      const { parent } = await businessServiceInstance.requireActiveChild(kind, targetBusinessId);
      assertNotSelfDeal(userId, parent.ownerUserId);
    }

    if (data.cityId != null) {
      const city = await locationServiceInstance.resolveCity(this.db.instance, data.cityId);
      if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);
    }

    const deadlineAt = resolveRequestDeadline(data.deadlineAt ?? null);
    const isOpen = data.visibility === "OPEN";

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
        quantity: data.quantity != null ? toDecimalString(data.quantity) : null,
        unit,
        cityId: data.cityId ?? null,
        deliveryMode: data.deliveryMode,
        pricePreference: data.pricePreference,
        budgetPrice: data.budgetPrice != null ? toDecimalString(data.budgetPrice) : null,
        deadlineAt,
        expiresAt: deadlineAt,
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
    const { parent } = await businessServiceInstance.requireActiveChild(kind, listing.businessId);
    assertNotSelfDeal(userId, parent.ownerUserId);

    if (data.cityId != null) {
      const city = await locationServiceInstance.resolveCity(this.db.instance, data.cityId);
      if (!city) throw new AppError("شهر انتخاب‌شده معتبر نیست.", 400);
    }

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
        unit: listing.unit,
        cityId: data.cityId ?? null,
        deliveryMode: "FLEXIBLE",
        pricePreference: "AWAITING_SUPPLIER",
        deadlineAt,
        expiresAt: deadlineAt,
        status: "OPEN",
        approvalStatus: "APPROVED",
        ownerUnread: true,
      })
      .$returningId();

    // No push notification — supplier sees this via messages unread badge.
    return this.getRequestForUser(userId, kind, inserted.id);
  }

  async getPriceInquiryUnreadCounts(userId: number) {
    const [buyerProduct, buyerInputs] = await Promise.all([
      this.countRequesterUnread("PRODUCT", userId),
      this.countRequesterUnread("INPUTS", userId),
    ]);
    const buyerUnread = buyerProduct + buyerInputs;

    const parent = await businessServiceInstance.findParentByOwner(userId);
    let supplierUnread = 0;
    if (parent) {
      const [productUnread, inputsUnread] = await Promise.all([
        this.countOwnerUnread("PRODUCT", parent.id),
        this.countOwnerUnread("INPUTS", parent.id),
      ]);
      supplierUnread = productUnread + inputsUnread;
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
    const synced = await this.syncAnsweredPriceInquiries(kind, rows);
    const withCounts = await this.withProposalCounts(kind, synced);
    const enriched = await this.enrichRequestRows(kind, withCounts);
    return {
      data: enriched.map((row) => ({ ...row, supplierUnread: row.ownerUnread })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listInbox(userId: number, kind: BusinessKind, query: SupplyMineQuerySchemaType) {
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    await businessServiceInstance.requireActiveChild(kind, parent.id);

    const t = tables(kind);
    const { page, limit, status } = query;
    const where = and(
      isNull(t.requests.deletedAt),
      isNull(t.requests.ownerDeletedAt),
      eq(t.requests.approvalStatus, "APPROVED"),
      inArray(t.requests.status, ["OPEN", "ORDERED", "EXPIRED", "CLOSED", "CANCELLED"]),
      or(eq(t.requests.visibility, "OPEN"), eq(t.requests.targetBusinessId, parent.id)),
      status ? eq(t.requests.status, status) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance.select().from(t.requests).where(where).orderBy(desc(t.requests.createdAt)).limit(limit).offset(page * limit),
      this.db.instance.select({ total: count() }).from(t.requests).where(where),
    ]);
    const synced = await this.syncAnsweredPriceInquiries(kind, rows);
    const withCounts = await this.withProposalCounts(kind, synced);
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

    const [synced] = await this.syncAnsweredPriceInquiries(kind, [row]);
    const request = synced ?? row;

    const parent = await businessServiceInstance.findParentByOwner(userId);
    const isRequester = request.requesterUserId === userId;
    const isOwner = parent != null && (request.targetBusinessId === parent.id || request.visibility === "OPEN");
    if (!isRequester && !isOwner) throw new AppError(...ErrorDefinitions.Http.Forbidden);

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

    const [enriched] = await this.enrichRequestRows(kind, [request]);

    return {
      ...(enriched ?? request),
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

  /** Hide a price inquiry only for the current party (buyer or supplier). */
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
      const bothSidesGone = row.ownerDeletedAt != null;
      await this.db.instance
        .update(t.requests)
        .set({
          requesterDeletedAt: now,
          requesterUnread: false,
          ...(bothSidesGone ? { deletedAt: now } : {}),
        })
        .where(eq(t.requests.id, id));
    } else {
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
    }

    return { id, deleted: true };
  }

  async createBid(userId: number, kind: BusinessKind, requestId: number, data: CreateSupplyBidSchemaType) {
    const parent = await businessServiceInstance.findParentByOwner(userId);
    if (!parent) throw new AppError("کسب‌وکاری ثبت نشده است.", 404);
    const child = await businessServiceInstance.findChild(kind, parent.id);
    if (!child || child.status !== "ACTIVE") {
      throw new AppError(
        kind === "PRODUCT" ? "این کسب‌وکار تامین‌کننده محصول فعال نیست." : "این کسب‌وکار تامین‌کننده نهاده فعال نیست.",
        403,
      );
    }

    const t = tables(kind);
    const [request] = await this.db.instance
      .select()
      .from(t.requests)
      .where(and(eq(t.requests.id, requestId), isNull(t.requests.deletedAt)))
      .limit(1);
    if (!request) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    assertOpenForBid(request.status);
    if (request.approvalStatus !== "APPROVED") throw new AppError("این درخواست هنوز تأیید نشده است.", 409);
    if (request.visibility === "DIRECT" && request.targetBusinessId !== parent.id) {
      throw new AppError("این درخواست برای کسب‌وکار شما نیست.", 403);
    }
    assertNotSelfDeal(request.requesterUserId, parent.ownerUserId);
    const bidUnit = data.unit ?? request.unit ?? null;
    if (request.requestKind !== "PRICE_INQUIRY") {
      assertBidUnit(request.unit, bidUnit);
    }

    if (data.listingId != null) {
      const listing = await this.requireActiveListing(kind, data.listingId);
      if (listing.businessId !== parent.id) throw new AppError("این محصول متعلق به کسب‌وکار شما نیست.", 400);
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
          listingId: data.listingId ?? null,
          status: "PENDING",
        })
        .$returningId();

      // Price-inquiry replies stay on the messages unread badge (no push notification).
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
        await notificationServiceInstance.createForUser(request.requesterUserId, {
          type: t.notifyBid,
          title: "پیشنهاد جدید",
          message: request.title,
          actionUrl: `/profile/business`,
          metadata: { requestId, bidId: inserted.id, kind },
        });
      }

      const [bid] = await this.db.instance.select().from(t.bids).where(eq(t.bids.id, inserted.id)).limit(1);
      return bid;
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "ER_DUP_ENTRY") {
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
    assertOpenForBid(request.status);

    const payload = patchPayload({
      price: data.price !== undefined ? String(data.price) : undefined,
      unit: data.unit === undefined ? undefined : data.unit,
      message: data.message,
      availableQty: data.availableQty !== undefined ? toDecimalString(data.availableQty) : undefined,
      deliveryDays: data.deliveryDays,
      listingId: data.listingId,
    });
    if (data.unit !== undefined && request.requestKind !== "PRICE_INQUIRY") {
      assertBidUnit(request.unit, data.unit);
    }
    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(t.bids).set(payload).where(eq(t.bids.id, bidId));
    }
    const [updated] = await this.db.instance.select().from(t.bids).where(eq(t.bids.id, bidId)).limit(1);
    return updated;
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

    await this.db.instance.update(t.bids).set({ status: "WITHDRAWN" }).where(eq(t.bids.id, bidId));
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
      assertOpenForBid(request.status);

      const [bid] = await tx
        .select()
        .from(t.bids)
        .where(and(eq(t.bids.id, bidId), eq(t.bids.requestId, requestId), eq(t.bids.status, "PENDING"), isNull(t.bids.deletedAt)))
        .limit(1);
      if (!bid) throw new AppError("پیشنهاد معتبر یافت نشد.", 404);

      const requestStamp = await tx
        .update(t.requests)
        .set({ status: "ORDERED", acceptedBidId: bid.id })
        .where(and(eq(t.requests.id, requestId), eq(t.requests.status, "OPEN")));
      if (mysqlAffectedRows(requestStamp) === 0) {
        throw new AppError("این درخواست قبلاً بسته شده است.", 409);
      }

      await tx.update(t.bids).set({ status: "ACCEPTED" }).where(eq(t.bids.id, bid.id));
      await tx
        .update(t.bids)
        .set({ status: "REJECTED" })
        .where(and(eq(t.bids.requestId, requestId), eq(t.bids.status, "PENDING"), sql`${t.bids.id} <> ${bid.id}`));

      const [orderInserted] = await tx
        .insert(t.orders)
        .values({
          requestId,
          bidId: bid.id,
          businessId: bid.businessId,
          requesterUserId: userId,
          agreedPrice: bid.price,
          quantity: request.quantity,
          unit: bid.unit ?? request.unit,
          status: "ACCEPTED",
        })
        .$returningId();

      return { request, bid, orderId: orderInserted.id };
    });

    const [owner] = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId, name: businessProfiles.name })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, result.bid.businessId))
      .limit(1);

    if (owner) {
      await conversationServiceInstance.findOrCreateSupplyConversation(
        userId,
        owner.ownerUserId,
        t.conversationContext,
        result.orderId,
        result.request.title,
      );
      await notificationServiceInstance.createForUser(owner.ownerUserId, {
        type: t.notifyOrder,
        title: "پیشنهاد شما پذیرفته شد",
        message: result.request.title,
        actionUrl: "/profile/business",
        metadata: { requestId, orderId: result.orderId, kind },
      });
    }

    const losers = await this.db.instance
      .select({ businessId: t.bids.businessId })
      .from(t.bids)
      .where(and(eq(t.bids.requestId, requestId), eq(t.bids.status, "REJECTED")));
    for (const loser of losers) {
      const [biz] = await this.db.instance
        .select({ ownerUserId: businessProfiles.ownerUserId })
        .from(businessProfiles)
        .where(eq(businessProfiles.id, loser.businessId))
        .limit(1);
      if (biz) {
        await notificationServiceInstance.createForUser(biz.ownerUserId, {
          type: t.notifyOrder,
          title: "پیشنهاد دیگری پذیرفته شد",
          message: result.request.title,
          metadata: { requestId, kind },
        });
      }
    }

    return this.getRequestForUser(userId, kind, requestId);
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
    if (order.status !== "ACCEPTED") throw new AppError("این سفارش قابل تغییر نیست.", 409);

    await this.db.instance.update(t.orders).set({ status: data.status }).where(eq(t.orders.id, orderId));
    const [updated] = await this.db.instance.select().from(t.orders).where(eq(t.orders.id, orderId)).limit(1);
    return updated;
  }

  async adminList(kind: BusinessKind, query: AdminSupplyRequestListQuerySchemaType) {
    const t = tables(kind);
    const { page, limit, status, approvalStatus } = query;
    const where = and(
      isNull(t.requests.deletedAt),
      status ? eq(t.requests.status, status) : undefined,
      approvalStatus ? eq(t.requests.approvalStatus, approvalStatus) : eq(t.requests.visibility, "OPEN"),
    );
    const [rows, [{ total }]] = await Promise.all([
      this.db.instance.select().from(t.requests).where(where).orderBy(desc(t.requests.createdAt)).limit(limit).offset(page * limit),
      this.db.instance.select({ total: count() }).from(t.requests).where(where),
    ]);
    return { data: rows, pagination: buildPagePagination(page, limit, total) };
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
        metadata: { requestId: id, kind },
      });
      return { id, rejected: true };
    }

    await this.db.instance
      .update(t.requests)
      .set({ status: "OPEN", approvalStatus: "APPROVED", ownerUnread: true })
      .where(eq(t.requests.id, id));

    const owners = await this.activeChildOwnerIds(kind);
    await Promise.all(
      owners.map((ownerUserId) =>
        notificationServiceInstance.createForUser(ownerUserId, {
          type: t.notifyRequest,
          title: "درخواست تامین باز",
          message: row.title,
          actionUrl: "/profile/business",
          metadata: { requestId: id, kind },
        }),
      ),
    );

    return { id, approved: true };
  }

  async expireOpenRequests() {
    const now = new Date();
    let expired = 0;
    for (const kind of ["PRODUCT", "INPUTS"] as const) {
      const t = tables(kind);
      const due = await this.db.instance
        .select({ id: t.requests.id })
        .from(t.requests)
        .where(and(eq(t.requests.status, "OPEN"), lte(t.requests.deadlineAt, now), isNull(t.requests.deletedAt)));
      if (due.length === 0) continue;
      const ids = due.map((r) => r.id);
      await this.db.instance.update(t.requests).set({ status: "EXPIRED" }).where(inArray(t.requests.id, ids));
      await this.db.instance
        .update(t.bids)
        .set({ status: "REJECTED" })
        .where(and(inArray(t.bids.requestId, ids), eq(t.bids.status, "PENDING")));
      expired += ids.length;
    }
    return { expired };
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
    },
  >(kind: BusinessKind, rows: T[]) {
    if (rows.length === 0) return [];

    const t = tables(kind);
    const listingIds = [
      ...new Set(rows.map((row) => row.listingId).filter((id): id is number => id != null && id > 0)),
    ];
    const businessIds = [
      ...new Set(
        rows.map((row) => row.targetBusinessId).filter((id): id is number => id != null && id > 0),
      ),
    ];

    const [listings, mediaRows, businesses] = await Promise.all([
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
        ? Promise.resolve([] as Array<{ id: number; name: string; slug: string | null }>)
        : this.db.instance
            .select({
              id: businessProfiles.id,
              name: businessProfiles.name,
              slug: businessProfiles.slug,
            })
            .from(businessProfiles)
            .where(inArray(businessProfiles.id, businessIds)),
    ]);

    const listingById = new Map(listings.map((row) => [row.id, row]));
    const coverByListing = new Map<number, string>();
    for (const media of mediaRows) {
      if (!coverByListing.has(media.listingId)) {
        coverByListing.set(media.listingId, media.filePath);
      }
    }
    const businessById = new Map(businesses.map((row) => [row.id, row]));

    return rows.map((row) => {
      const listing = row.listingId != null ? listingById.get(row.listingId) : undefined;
      const coverPath = row.listingId != null ? coverByListing.get(row.listingId) ?? null : null;
      const business =
        row.targetBusinessId != null ? businessById.get(row.targetBusinessId) : undefined;

      return {
        ...row,
        title: listing?.title ?? row.title,
        referenceImagePath: row.referenceImagePath ?? null,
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
              name: business.name,
              slug: business.slug,
            }
          : null,
      };
    });
  }

  private async enrichBids<T extends { businessId: number }>(kind: BusinessKind, bids: T[]) {
    if (bids.length === 0) return [];
    const businessIds = [...new Set(bids.map((bid) => bid.businessId))];
    const businesses = await this.db.instance
      .select({
        id: businessProfiles.id,
        name: businessProfiles.name,
        slug: businessProfiles.slug,
      })
      .from(businessProfiles)
      .where(inArray(businessProfiles.id, businessIds));
    const byId = new Map(businesses.map((row) => [row.id, row]));
    return bids.map((bid) => {
      const business = byId.get(bid.businessId);
      return {
        ...bid,
        business: business
          ? { id: business.id, name: business.name, slug: business.slug }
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
      .where(and(eq(t.listings.id, listingId), eq(t.listings.status, "ACTIVE"), isNull(t.listings.deletedAt)))
      .limit(1);
    if (row) return row;

    const other = tables(kind === "PRODUCT" ? "INPUTS" : "PRODUCT");
    const [cross] = await this.db.instance
      .select({ id: other.listings.id })
      .from(other.listings)
      .where(and(eq(other.listings.id, listingId), isNull(other.listings.deletedAt)))
      .limit(1);
    if (cross) throw new AppError("این محصول در این فهرست نیست.", 400);
    throw new AppError("محصول یافت نشد.", 404);
  }

  private async notifyBusinessOwner(
    kind: BusinessKind,
    businessId: number,
    type: "PRODUCT_SUPPLY_REQUEST" | "INPUTS_SUPPLY_REQUEST",
    title: string,
    message: string,
    requestId: number,
  ) {
    const [biz] = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, businessId))
      .limit(1);
    if (!biz) return;
    await notificationServiceInstance.createForUser(biz.ownerUserId, {
      type,
      title,
      message,
      actionUrl: "/profile/business",
      metadata: { requestId, kind },
    });
  }

  private async activeChildOwnerIds(kind: BusinessKind) {
    const child = kind === "PRODUCT" ? productBusinessProfiles : inputsBusinessProfiles;
    const rows = await this.db.instance
      .select({ ownerUserId: businessProfiles.ownerUserId })
      .from(businessProfiles)
      .innerJoin(child, eq(child.businessId, businessProfiles.id))
      .where(and(eq(businessProfiles.status, "ACTIVE"), isNull(businessProfiles.deletedAt), eq(child.status, "ACTIVE")));
    return [...new Set(rows.map((r) => r.ownerUserId))];
  }
}

export const supplyRequestServiceInstance = new SupplyRequestService(dbServiceInstance);
