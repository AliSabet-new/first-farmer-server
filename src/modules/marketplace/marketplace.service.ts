import { and, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";

import {
  businessSupplierProfiles,
  businessProfiles,
  catalogProducts,
  cities,
  marketplaceOrders,
  marketplaceProposals,
  marketplaceRequests,
  provinces,
  supplierProducts,
  users,
} from "@/config";
import { ErrorDefinitions, parseStringArray, toDecimalString, toPublicStoragePath } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { businessServiceInstance } from "@modules/business";
import { touchBusinessLastActive } from "@modules/business/business-activity.utils";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { supplierProductServiceInstance } from "@modules/supplier-product";
import {
  computeRemainingMarketplaceQuantity,
  fetchAcceptedMarketplaceQuantitiesByRequestId,
  getAcceptedMarketplaceQuantity,
  resolveProposalFillQuantity,
} from "@modules/marketplace/marketplace-fulfillment.utils";

import type {
  CreateMarketplaceProposalSchemaType,
  CreateMarketplaceRequestSchemaType,
  CreatePriceInquirySchemaType,
} from "@modules/marketplace/marketplace.dto";

export class MarketplaceService {
  constructor(private readonly db: DBService) {}

  async createRequest(
    userId: number,
    data: CreateMarketplaceRequestSchemaType,
    referenceImagePath?: string | null,
  ) {
    if (data.visibility === "DIRECT") {
      await this.assertActiveSupplierBusiness(data.targetBusinessId!);
      await this.assertNotOwnBusiness(userId, data.targetBusinessId!);
    }

    // Catalog product is optional legacy; Meydan-style RFPs are free-text only.
    if (data.catalogProductId != null) {
      const [catalog] = await this.db.instance
        .select({ id: catalogProducts.id })
        .from(catalogProducts)
        .where(and(eq(catalogProducts.id, data.catalogProductId), eq(catalogProducts.isActive, true)))
        .limit(1);

      if (!catalog) throw new AppError("محصول کاتالوگ یافت نشد.", 404);
    }

    const [inserted] = await this.db.instance
      .insert(marketplaceRequests)
      .values({
        requesterUserId: userId,
        kind: "PRODUCT",
        visibility: data.visibility,
        targetBusinessId: data.visibility === "DIRECT" ? data.targetBusinessId! : null,
        catalogProductId: data.catalogProductId ?? null,
        title: data.title,
        productType: data.productType ?? null,
        description: data.description,
        referenceImagePath: referenceImagePath ?? null,
        quantity: toDecimalString(data.quantity)!,
        unit: data.unit,
        provinceId: data.provinceId,
        cityId: data.cityId,
        deliveryMode: data.deliveryMode,
        pricePreference: data.pricePreference,
        budgetPrice: data.pricePreference === "HAS_PRICE" ? toDecimalString(data.budgetPrice) ?? null : null,
        targetSupplierRoles: data.targetSupplierRoles?.length ? data.targetSupplierRoles : null,
        deadlineAt: data.deliveryMode === "EXACT_DATE" ? data.deadlineAt ?? null : null,
        expiresAt: new Date(Date.now() + data.activeDays * 24 * 60 * 60 * 1000),
        status: "OPEN",
        approvalStatus: "PENDING",
      })
      .$returningId();

    const request = await this.findRequestById(inserted.id);
    void this.notifyAdminsOfNewRequest(request);
    return this.withFulfillment(request, { proposalsCount: 0 });
  }

  /** Instant quote ask on a supplier catalog product — no admin gate. */
  async createPriceInquiry(
    userId: number,
    data: CreatePriceInquirySchemaType,
    referenceImagePath?: string | null,
  ) {
    const product = await supplierProductServiceInstance.getById(data.supplierProductId, {
      publicOnly: true,
    });

    await this.assertActiveSupplierBusiness(product.businessId);
    await this.assertNotOwnBusiness(userId, product.businessId);

    if (
      product.minOrderQty != null &&
      Number(product.minOrderQty) > 0 &&
      data.quantity < Number(product.minOrderQty)
    ) {
      throw new AppError("مقدار کمتر از حداقل سفارش این محصول است.", 400);
    }

    let description =
      data.description?.trim() ||
      `سلام، به محصول «${product.title}» علاقه‌مندم و قیمت و جزئیات بیشتر می‌خواستم. منتظر پاسخ شما هستم.`;

    if (data.shareContact) {
      const [user] = await this.db.instance
        .select({ phone: users.phone, firstName: users.firstName, lastName: users.lastName })
        .from(users)
        .where(and(eq(users.id, userId), isNull(users.deletedAt)))
        .limit(1);
      if (user?.phone) {
        const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
        description = `${description}\n\n— تماس: ${user.phone}${name ? ` (${name})` : ""}`;
      }
    }

    const [inserted] = await this.db.instance
      .insert(marketplaceRequests)
      .values({
        requesterUserId: userId,
        kind: "PRICE_INQUIRY",
        visibility: "DIRECT",
        targetBusinessId: product.businessId,
        supplierProductId: product.id,
        catalogProductId: product.catalogProductId ?? null,
        title: `استعلام قیمت: ${product.title}`,
        productType: product.title,
        description,
        referenceImagePath: referenceImagePath ?? null,
        quantity: toDecimalString(data.quantity)!,
        unit: product.unit ?? "TON",
        deliveryMode: "FLEXIBLE",
        pricePreference: "AWAITING_SUPPLIER",
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        status: "OPEN",
        approvalStatus: "APPROVED",
        supplierUnread: true,
        requesterUnread: false,
      })
      .$returningId();

    const request = await this.findRequestById(inserted.id);
    void this.notifySuppliersOfNewRequest(request, userId);
    return this.withFulfillment(request, { proposalsCount: 0 });
  }

  private async notifyAdminsOfNewRequest(request: { id: number; title: string }) {
    const admins = await this.db.instance
      .select({ id: users.id })
      .from(users)
      .where(and(inArray(users.role, ["ADMIN", "SUPER_ADMIN"]), isNull(users.deletedAt)));

    for (const admin of admins) {
      void notificationServiceInstance.createForUser(admin.id, {
        type: "MARKETPLACE_REQUEST",
        title: "درخواست تأمین جدید",
        message: `درخواست «${request.title}» در انتظار تأیید است.`,
        actionUrl: `/admin/marketplace-requests?id=${request.id}`,
        metadata: { requestId: request.id },
      });
    }
  }

  /** Called after admin approval — opens the request to suppliers. */
  async notifySuppliersAfterApproval(requestId: number) {
    const request = await this.findRequestById(requestId);
    void this.notifySuppliersOfNewRequest(request, request.requesterUserId);
  }

  private async notifySuppliersOfNewRequest(
    request: typeof marketplaceRequests.$inferSelect,
    requesterUserId: number,
  ) {
    const isInquiry = request.kind === "PRICE_INQUIRY";
    const title = isInquiry
      ? "استعلام قیمت جدید"
      : request.visibility === "DIRECT"
        ? "درخواست خرید مستقیم"
        : "نیازمندی جدید خریداران";
    const message = isInquiry
      ? `برای «${request.title}» استعلام قیمت ثبت شد.`
      : `برای «${request.title}» درخواست خرید ثبت شد. می‌توانید پیشنهاد قیمت بدهید.`;
    const actionUrl = isInquiry
      ? `/profile/requests/${request.id}?from=business`
      : `/profile/requests/${request.id}?from=business`;
    const metadata = {
      requestId: request.id,
      kind: request.kind,
      visibility: request.visibility,
      targetSupplierRoles: parseStringArray(request.targetSupplierRoles),
    };

    if (request.visibility === "DIRECT" && request.targetBusinessId) {
      const [business] = await this.db.instance
        .select({ ownerUserId: businessProfiles.ownerUserId })
        .from(businessProfiles)
        .where(eq(businessProfiles.id, request.targetBusinessId))
        .limit(1);

      if (business && business.ownerUserId !== requesterUserId) {
        void notificationServiceInstance.createForUser(business.ownerUserId, {
          type: "MARKETPLACE_REQUEST",
          title,
          message,
          actionUrl,
          metadata,
        });
      }
      return;
    }

    const targetRoles = parseStringArray(request.targetSupplierRoles);
    const ownerIds = await businessServiceInstance.listActiveSupplierOwnerUserIds(requesterUserId, {
      supplierRoles: targetRoles.length ? targetRoles : null,
    });

    for (const ownerUserId of ownerIds) {
      void notificationServiceInstance.createForUser(ownerUserId, {
        type: "MARKETPLACE_REQUEST",
        title,
        message,
        actionUrl,
        metadata,
      });
    }
  }

  async listMyRequests(userId: number, kind: "PRODUCT" | "PRICE_INQUIRY" = "PRODUCT") {
    const rows = await this.db.instance
      .select({
        request: marketplaceRequests,
        catalogName: catalogProducts.name,
        provinceName: provinces.name,
        cityName: cities.name,
        supplierProductTitle: supplierProducts.title,
        targetBusinessName: businessProfiles.name,
        targetBusinessSlug: businessProfiles.slug,
      })
      .from(marketplaceRequests)
      .leftJoin(catalogProducts, eq(marketplaceRequests.catalogProductId, catalogProducts.id))
      .leftJoin(provinces, eq(marketplaceRequests.provinceId, provinces.id))
      .leftJoin(cities, eq(marketplaceRequests.cityId, cities.id))
      .leftJoin(supplierProducts, eq(marketplaceRequests.supplierProductId, supplierProducts.id))
      .leftJoin(businessProfiles, eq(marketplaceRequests.targetBusinessId, businessProfiles.id))
      .where(
        and(
          eq(marketplaceRequests.requesterUserId, userId),
          eq(marketplaceRequests.kind, kind),
          isNull(marketplaceRequests.deletedAt),
        ),
      )
      .orderBy(desc(marketplaceRequests.createdAt));

    const requestIds = rows.map((row) => row.request.id);
    const proposalCounts = new Map<number, number>();

    if (requestIds.length) {
      const counts = await this.db.instance
        .select({
          requestId: marketplaceProposals.requestId,
          total: sql<number>`count(*)`.mapWith(Number),
        })
        .from(marketplaceProposals)
        .where(
          and(inArray(marketplaceProposals.requestId, requestIds), isNull(marketplaceProposals.deletedAt)),
        )
        .groupBy(marketplaceProposals.requestId);

      for (const row of counts) {
        proposalCounts.set(row.requestId, row.total);
      }
    }

    const acceptedMap = await fetchAcceptedMarketplaceQuantitiesByRequestId(
      this.db.instance,
      requestIds,
    );

    return rows.map((row) => {
      const acceptedQuantity = acceptedMap.get(row.request.id) ?? 0;
      return {
        ...row.request,
        referenceImagePath: toPublicStoragePath(row.request.referenceImagePath) ?? row.request.referenceImagePath,
        provinceName: row.provinceName ?? null,
        cityName: row.cityName ?? null,
        catalogProduct: row.catalogName
          ? { id: row.request.catalogProductId!, name: row.catalogName }
          : null,
        supplierProduct: row.request.supplierProductId
          ? {
              id: row.request.supplierProductId,
              title: row.supplierProductTitle ?? row.request.title,
            }
          : null,
        targetBusiness:
          row.request.targetBusinessId && row.targetBusinessName
            ? {
                id: row.request.targetBusinessId,
                name: row.targetBusinessName,
                slug: row.targetBusinessSlug ?? undefined,
              }
            : null,
        proposalsCount: proposalCounts.get(row.request.id) ?? 0,
        acceptedQuantity,
        remainingQuantity: computeRemainingMarketplaceQuantity(row.request.quantity, acceptedQuantity),
      };
    });
  }

  async getRequest(userId: number, id: number) {
    const request = await this.findRequestById(id);
    await this.assertCanViewRequest(userId, request);
    await this.markRequestRead(userId, request);
    const proposals = await this.listProposals(userId, id);
    const acceptedQuantity = await getAcceptedMarketplaceQuantity(this.db.instance, id);
    const refreshed = await this.findRequestById(id);
    return {
      ...refreshed,
      proposals,
      proposalsCount: proposals.length,
      acceptedQuantity,
      remainingQuantity: computeRemainingMarketplaceQuantity(request.quantity, acceptedQuantity),
    };
  }

  async listIncomingRequests(userId: number, kind: "PRODUCT" | "PRICE_INQUIRY" = "PRODUCT") {
    const businesses = await this.db.instance
      .select({
        id: businessProfiles.id,
        supplierRoles: businessSupplierProfiles.supplierRoles,
      })
      .from(businessProfiles)
      .innerJoin(businessSupplierProfiles, eq(businessSupplierProfiles.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessProfiles.ownerUserId, userId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(businessProfiles.kind, "SUPPLIER"),
        ),
      )
      .orderBy(desc(businessProfiles.createdAt));
    if (!businesses.length) {
      return [];
    }

    const businessIds = businesses.map((b) => b.id);
    const ownedRoles = new Set(
      businesses.flatMap((business) => parseStringArray(business.supplierRoles)),
    );

    const isInquiry = kind === "PRICE_INQUIRY";
    // Answered inquiries become CLOSED — keep them visible in the supplier inbox.
    const statusFilter = isInquiry
      ? inArray(marketplaceRequests.status, ["OPEN", "CLOSED"])
      : eq(marketplaceRequests.status, "OPEN");
    const expiryFilter = isInquiry
      ? undefined
      : or(isNull(marketplaceRequests.expiresAt), sql`${marketplaceRequests.expiresAt} > NOW()`);

    const rows = await this.db.instance
      .select({
        request: marketplaceRequests,
        provinceName: provinces.name,
        cityName: cities.name,
        supplierProductTitle: supplierProducts.title,
      })
      .from(marketplaceRequests)
      .leftJoin(provinces, eq(marketplaceRequests.provinceId, provinces.id))
      .leftJoin(cities, eq(marketplaceRequests.cityId, cities.id))
      .leftJoin(supplierProducts, eq(marketplaceRequests.supplierProductId, supplierProducts.id))
      .where(
        and(
          eq(marketplaceRequests.kind, kind),
          statusFilter,
          eq(marketplaceRequests.approvalStatus, "APPROVED"),
          isNull(marketplaceRequests.deletedAt),
          expiryFilter,
          ne(marketplaceRequests.requesterUserId, userId),
          or(
            eq(marketplaceRequests.visibility, "OPEN_BID"),
            and(
              eq(marketplaceRequests.visibility, "DIRECT"),
              inArray(marketplaceRequests.targetBusinessId, businessIds),
            ),
          ),
        ),
      )
      .orderBy(desc(marketplaceRequests.createdAt));

    const filtered = rows.filter(({ request }) => {
      if (request.visibility === "DIRECT") return true;
      const requestedRoles = parseStringArray(request.targetSupplierRoles);
      if (!requestedRoles.length) return true;
      return requestedRoles.some((role) => ownedRoles.has(role));
    });

    const acceptedMap = await fetchAcceptedMarketplaceQuantitiesByRequestId(
      this.db.instance,
      filtered.map((row) => row.request.id),
    );

    return filtered
      .map((row) => {
        const acceptedQuantity = acceptedMap.get(row.request.id) ?? 0;
        const remainingQuantity = computeRemainingMarketplaceQuantity(
          row.request.quantity,
          acceptedQuantity,
        );
        return {
          ...row.request,
          referenceImagePath:
            toPublicStoragePath(row.request.referenceImagePath) ?? row.request.referenceImagePath,
          provinceName: row.provinceName ?? null,
          cityName: row.cityName ?? null,
          supplierProduct: row.request.supplierProductId
            ? {
                id: row.request.supplierProductId,
                title: row.supplierProductTitle ?? row.request.title,
              }
            : null,
          acceptedQuantity,
          remainingQuantity,
        };
      })
      .filter((row) => isInquiry || row.remainingQuantity > 0);
  }

  async getPriceInquiryUnreadCounts(userId: number) {
    const openInquiryWhere = and(
      eq(marketplaceRequests.kind, "PRICE_INQUIRY"),
      eq(marketplaceRequests.status, "OPEN"),
      eq(marketplaceRequests.approvalStatus, "APPROVED"),
      isNull(marketplaceRequests.deletedAt),
      or(isNull(marketplaceRequests.expiresAt), sql`${marketplaceRequests.expiresAt} > NOW()`),
    );

    const [buyerRow] = await this.db.instance
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(marketplaceRequests)
      .where(
        and(
          openInquiryWhere,
          eq(marketplaceRequests.requesterUserId, userId),
          eq(marketplaceRequests.requesterUnread, true),
        ),
      );

    const businesses = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.ownerUserId, userId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(businessProfiles.kind, "SUPPLIER"),
        ),
      );
    const businessIds = businesses.map((b) => b.id);

    let supplierUnread = 0;
    if (businessIds.length) {
      const [sellerRow] = await this.db.instance
        .select({ total: sql<number>`count(*)`.mapWith(Number) })
        .from(marketplaceRequests)
        .where(
          and(
            openInquiryWhere,
            eq(marketplaceRequests.supplierUnread, true),
            inArray(marketplaceRequests.targetBusinessId, businessIds),
          ),
        );
      supplierUnread = sellerRow?.total ?? 0;
    }

    return {
      buyerUnread: buyerRow?.total ?? 0,
      supplierUnread,
      unread: (buyerRow?.total ?? 0) + supplierUnread,
    };
  }

  async cancelRequest(userId: number, id: number) {
    const request = await this.findRequestById(id);

    if (request.requesterUserId !== userId) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }

    if (request.status !== "OPEN") {
      throw new AppError("فقط درخواست‌های باز قابل لغو هستند.", 400);
    }

    await this.db.instance
      .update(marketplaceRequests)
      .set({
        status: "CANCELLED",
        requesterUnread: false,
        supplierUnread: false,
      })
      .where(eq(marketplaceRequests.id, id));

    return this.findRequestById(id);
  }

  async deletePriceInquiry(userId: number, id: number) {
    const request = await this.findRequestById(id);

    if (request.kind !== "PRICE_INQUIRY") {
      throw new AppError("فقط استعلام قیمت قابل حذف است.", 400);
    }

    const isRequester = request.requesterUserId === userId;
    let isTargetSupplier = false;

    if (request.targetBusinessId) {
      const [owned] = await this.db.instance
        .select({ id: businessProfiles.id })
        .from(businessProfiles)
        .where(
          and(
            eq(businessProfiles.id, request.targetBusinessId),
            eq(businessProfiles.ownerUserId, userId),
            isNull(businessProfiles.deletedAt),
          ),
        )
        .limit(1);
      isTargetSupplier = Boolean(owned);
    }

    if (!isRequester && !isTargetSupplier) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }

    await this.db.instance
      .update(marketplaceRequests)
      .set({
        deletedAt: new Date(),
        requesterUnread: false,
        supplierUnread: false,
      })
      .where(eq(marketplaceRequests.id, id));

    return { id, deleted: true };
  }

  async createProposal(userId: number, requestId: number, data: CreateMarketplaceProposalSchemaType) {
    const request = await this.findRequestById(requestId);
    const business = await businessServiceInstance.getActiveSupplierBusinessForOwner(
      userId,
      data.businessId,
    );

    if (!business) {
      throw new AppError("کسب‌وکار فعال تامین‌کننده یافت نشد.", 403);
    }

    if (request.requesterUserId === userId) {
      throw new AppError("نمی‌توانید روی درخواست خودتان پیشنهاد بدهید.", 400);
    }

    if (request.status !== "OPEN") {
      throw new AppError("این درخواست دیگر باز نیست.", 400);
    }

    if (request.approvalStatus !== "APPROVED") {
      throw new AppError("این درخواست هنوز تأیید نشده است.", 400);
    }

    if (request.expiresAt && new Date(request.expiresAt).getTime() < Date.now()) {
      throw new AppError("مهلت این درخواست به پایان رسیده است.", 400);
    }

    if (request.visibility === "DIRECT" && request.targetBusinessId !== business.id) {
      throw new AppError("این درخواست مستقیم برای کسب‌وکار شما نیست.", 403);
    }

    const acceptedQuantity = await getAcceptedMarketplaceQuantity(this.db.instance, requestId);
    const remainingQuantity = computeRemainingMarketplaceQuantity(request.quantity, acceptedQuantity);
    if (remainingQuantity <= 0) {
      throw new AppError("مقدار این درخواست به‌طور کامل تأمین شده است.", 400);
    }

    const availableQty =
      data.availableQty ??
      (request.kind === "PRICE_INQUIRY" ? remainingQuantity : undefined);

    if (availableQty == null || !Number.isFinite(availableQty) || availableQty <= 0) {
      throw new AppError("مقدار قابل تأمین الزامی است.", 400);
    }

    if (availableQty > remainingQuantity) {
      throw new AppError("مقدار پیشنهاد از مقدار باقی‌مانده درخواست بیشتر است.", 400);
    }

    let supplierProduct: Awaited<
      ReturnType<typeof supplierProductServiceInstance.assertOwnedActiveProduct>
    > | null = null;

    const linkedProductId = data.supplierProductId ?? request.supplierProductId ?? null;

    if (linkedProductId != null) {
      supplierProduct = await supplierProductServiceInstance.assertOwnedActiveProduct(
        business.id,
        linkedProductId,
      );

      // Capacity / MOQ are soft catalog hints — don't block Alibaba-style quote replies.
      if (request.kind !== "PRICE_INQUIRY") {
        if (
          supplierProduct.minOrderQty != null &&
          Number(supplierProduct.minOrderQty) > 0 &&
          availableQty < Number(supplierProduct.minOrderQty)
        ) {
          throw new AppError("مقدار پیشنهاد کمتر از حداقل سفارش این محصول است.", 400);
        }

        if (
          supplierProduct.capacityAmount != null &&
          Number(supplierProduct.capacityAmount) > 0 &&
          availableQty > Number(supplierProduct.capacityAmount)
        ) {
          throw new AppError("مقدار پیشنهاد از ظرفیت اعلام‌شده این محصول بیشتر است.", 400);
        }
      }
    }

    const [existing] = await this.db.instance
      .select({ id: marketplaceProposals.id })
      .from(marketplaceProposals)
      .where(
        and(eq(marketplaceProposals.requestId, requestId), eq(marketplaceProposals.businessId, business.id)),
      )
      .limit(1);

    if (existing) {
      throw new AppError("شما قبلاً برای این درخواست پیشنهاد داده‌اید.", 409);
    }

    const [inserted] = await this.db.instance
      .insert(marketplaceProposals)
      .values({
        requestId,
        businessId: business.id,
        supplierProductId: supplierProduct?.id ?? null,
        price: toDecimalString(data.price)!,
        message: data.message ?? null,
        deliveryDays: data.deliveryDays ?? null,
        availableQty: toDecimalString(availableQty)!,
        status: "PENDING",
      })
      .$returningId();

    await touchBusinessLastActive(this.db.instance, business.id);

    const isInquiry = request.kind === "PRICE_INQUIRY";

    await this.db.instance
      .update(marketplaceRequests)
      .set({
        requesterUnread: true,
        supplierUnread: false,
        // Quote reply closes the inquiry — it is not a supply RFQ / order path.
        ...(isInquiry ? { status: "CLOSED" as const } : {}),
      })
      .where(eq(marketplaceRequests.id, requestId));

    void notificationServiceInstance.createForUser(request.requesterUserId, {
      type: "MARKETPLACE_PROPOSAL",
      title: isInquiry ? "پاسخ استعلام قیمت" : "پیشنهاد قیمت جدید",
      message: supplierProduct
        ? `برای «${request.title}» پیشنهاد روی محصول «${supplierProduct.title}» ثبت شد.`
        : `برای «${request.title}» یک پیشنهاد قیمت ثبت شد.`,
      actionUrl: isInquiry
        ? `/profile/requests/${requestId}?source=inquiry`
        : `/profile/requests/${requestId}`,
      metadata: {
        requestId,
        proposalId: inserted.id,
        businessId: business.id,
        supplierProductId: supplierProduct?.id ?? null,
        kind: request.kind,
      },
    });

    return this.findProposalById(inserted.id);
  }

  async listProposals(userId: number, requestId: number) {
    const request = await this.findRequestById(requestId);
    await this.assertCanViewRequest(userId, request);

    const businesses = await businessServiceInstance.listActiveSupplierBusinessesForOwner(userId);
    const businessIds = businesses.map((b) => b.id);
    const isRequester = request.requesterUserId === userId;

    const rows = await this.db.instance
      .select({
        id: marketplaceProposals.id,
        requestId: marketplaceProposals.requestId,
        businessId: marketplaceProposals.businessId,
        supplierProductId: marketplaceProposals.supplierProductId,
        price: marketplaceProposals.price,
        message: marketplaceProposals.message,
        deliveryDays: marketplaceProposals.deliveryDays,
        availableQty: marketplaceProposals.availableQty,
        status: marketplaceProposals.status,
        createdAt: marketplaceProposals.createdAt,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
      })
      .from(marketplaceProposals)
      .innerJoin(businessProfiles, eq(marketplaceProposals.businessId, businessProfiles.id))
      .where(
        and(
          eq(marketplaceProposals.requestId, requestId),
          isNull(marketplaceProposals.deletedAt),
          isRequester
            ? undefined
            : businessIds.length
              ? inArray(marketplaceProposals.businessId, businessIds)
              : eq(marketplaceProposals.businessId, -1),
        ),
      )
      .orderBy(desc(marketplaceProposals.createdAt));

    if (!isRequester && !businessIds.length) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }

    const supplierProductIds = rows
      .map((row) => row.supplierProductId)
      .filter((id): id is number => typeof id === "number" && id > 0);

    const supplierProductMap = new Map<number, { id: number; title: string; unit: string | null }>();
    if (supplierProductIds.length) {
      const productRows = await this.db.instance
        .select({
          id: supplierProducts.id,
          title: supplierProducts.title,
          unit: supplierProducts.unit,
        })
        .from(supplierProducts)
        .where(inArray(supplierProducts.id, supplierProductIds));
      for (const product of productRows) {
        supplierProductMap.set(product.id, product);
      }
    }

    return rows.map((row) => ({
      id: row.id,
      requestId: row.requestId,
      businessId: row.businessId,
      supplierProductId: row.supplierProductId,
      price: row.price,
      message: row.message,
      deliveryDays: row.deliveryDays,
      availableQty: row.availableQty,
      status: row.status,
      createdAt: row.createdAt,
      business: {
        id: row.businessId,
        name: row.businessName,
        slug: row.businessSlug,
      },
      supplierProduct: row.supplierProductId
        ? supplierProductMap.get(row.supplierProductId) ?? null
        : null,
    }));
  }

  async acceptProposal(userId: number, proposalId: number) {
    const proposal = await this.findProposalById(proposalId);
    const request = await this.findRequestById(proposal.requestId);

    if (request.kind === "PRICE_INQUIRY") {
      throw new AppError(
        "استعلام قیمت سفارش ایجاد نمی‌کند؛ این فقط پاسخ قیمت است.",
        400,
      );
    }

    if (request.requesterUserId !== userId) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }

    if (request.status !== "OPEN") {
      throw new AppError("این درخواست دیگر باز نیست.", 400);
    }

    if (request.approvalStatus !== "APPROVED") {
      throw new AppError("این درخواست هنوز تأیید نشده است.", 400);
    }

    if (proposal.status !== "PENDING") {
      throw new AppError("این پیشنهاد قابل پذیرش نیست.", 400);
    }

    return this.db.instance.transaction(async (tx) => {
      const acceptedQuantity = await getAcceptedMarketplaceQuantity(tx, proposal.requestId);
      const remainingQuantity = computeRemainingMarketplaceQuantity(request.quantity, acceptedQuantity);
      const fillQuantity = resolveProposalFillQuantity(proposal.availableQty, request.quantity);

      if (fillQuantity <= 0 || fillQuantity > remainingQuantity) {
        throw new AppError("مقدار این پیشنهاد از مقدار باقی‌مانده درخواست بیشتر است.", 400);
      }

      await tx
        .update(marketplaceProposals)
        .set({
          status: "ACCEPTED",
          availableQty: toDecimalString(fillQuantity)!,
        })
        .where(eq(marketplaceProposals.id, proposalId));

      const totalAccepted = acceptedQuantity + fillQuantity;
      const fulfilled = totalAccepted >= Number(request.quantity ?? 0);

      await tx
        .update(marketplaceRequests)
        .set({
          status: fulfilled ? "FULFILLED" : "OPEN",
          acceptedProposalId: request.acceptedProposalId ?? proposalId,
        })
        .where(eq(marketplaceRequests.id, proposal.requestId));

      const [insertedOrder] = await tx
        .insert(marketplaceOrders)
        .values({
          requestId: proposal.requestId,
          proposalId,
          businessId: proposal.businessId,
          requesterUserId: userId,
          agreedPrice: proposal.price,
          quantity: toDecimalString(fillQuantity)!,
          unit: request.unit,
          status: "PENDING",
        })
        .$returningId();

      const [business] = await tx
        .select({ ownerUserId: businessProfiles.ownerUserId, name: businessProfiles.name })
        .from(businessProfiles)
        .where(eq(businessProfiles.id, proposal.businessId))
        .limit(1);

      if (business) {
        void notificationServiceInstance.createForUser(business.ownerUserId, {
          type: "MARKETPLACE_PROPOSAL",
          title: "پیشنهاد شما پذیرفته شد",
          message: `پیشنهاد شما برای درخواست «${request.title}» پذیرفته شد.`,
          actionUrl: `/profile/orders?role=supplier`,
          metadata: { orderId: insertedOrder.id, proposalId },
        });
      }

      return {
        orderId: insertedOrder.id,
        requestId: proposal.requestId,
        proposalId,
        remainingQuantity: computeRemainingMarketplaceQuantity(request.quantity, totalAccepted),
        fulfilled,
      };
    });
  }

  private withFulfillment<T extends { quantity?: string | number | null }>(
    request: T,
    extra?: Record<string, unknown>,
  ) {
    return {
      ...request,
      acceptedQuantity: 0,
      remainingQuantity: computeRemainingMarketplaceQuantity(request.quantity, 0),
      ...extra,
    };
  }

  private async findRequestById(id: number) {
    const [row] = await this.db.instance
      .select({
        request: marketplaceRequests,
        provinceName: provinces.name,
        cityName: cities.name,
        targetBusinessName: businessProfiles.name,
        targetBusinessSlug: businessProfiles.slug,
        supplierProductTitle: supplierProducts.title,
        supplierProductUnit: supplierProducts.unit,
      })
      .from(marketplaceRequests)
      .leftJoin(provinces, eq(marketplaceRequests.provinceId, provinces.id))
      .leftJoin(cities, eq(marketplaceRequests.cityId, cities.id))
      .leftJoin(businessProfiles, eq(marketplaceRequests.targetBusinessId, businessProfiles.id))
      .leftJoin(supplierProducts, eq(marketplaceRequests.supplierProductId, supplierProducts.id))
      .where(and(eq(marketplaceRequests.id, id), isNull(marketplaceRequests.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return {
      ...row.request,
      referenceImagePath: toPublicStoragePath(row.request.referenceImagePath) ?? row.request.referenceImagePath,
      provinceName: row.provinceName ?? null,
      cityName: row.cityName ?? null,
      targetBusiness:
        row.request.targetBusinessId && row.targetBusinessName
          ? {
              id: row.request.targetBusinessId,
              name: row.targetBusinessName,
              slug: row.targetBusinessSlug ?? undefined,
            }
          : null,
      supplierProduct: row.request.supplierProductId
        ? {
            id: row.request.supplierProductId,
            title: row.supplierProductTitle ?? row.request.title,
            unit: row.supplierProductUnit ?? row.request.unit,
          }
        : null,
    };
  }

  private async markRequestRead(
    userId: number,
    request: typeof marketplaceRequests.$inferSelect,
  ) {
    if (request.kind !== "PRICE_INQUIRY") return;

    if (request.requesterUserId === userId && request.requesterUnread) {
      await this.db.instance
        .update(marketplaceRequests)
        .set({ requesterUnread: false })
        .where(eq(marketplaceRequests.id, request.id));
      return;
    }

    if (request.targetBusinessId && request.supplierUnread) {
      const [owned] = await this.db.instance
        .select({ id: businessProfiles.id })
        .from(businessProfiles)
        .where(
          and(
            eq(businessProfiles.id, request.targetBusinessId),
            eq(businessProfiles.ownerUserId, userId),
            isNull(businessProfiles.deletedAt),
          ),
        )
        .limit(1);

      if (owned) {
        await this.db.instance
          .update(marketplaceRequests)
          .set({ supplierUnread: false })
          .where(eq(marketplaceRequests.id, request.id));
      }
    }
  }

  private async findProposalById(id: number) {
    const [row] = await this.db.instance
      .select()
      .from(marketplaceProposals)
      .where(and(eq(marketplaceProposals.id, id), isNull(marketplaceProposals.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async assertCanViewRequest(
    userId: number,
    request: typeof marketplaceRequests.$inferSelect,
  ) {
    if (request.requesterUserId === userId) return;

    if (request.approvalStatus !== "APPROVED") {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }

    const businesses = await businessServiceInstance.listActiveSupplierBusinessesForOwner(userId);
    if (!businesses.length) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }

    if (request.visibility === "DIRECT") {
      const ownsTarget = businesses.some((b) => b.id === request.targetBusinessId);
      if (!ownsTarget) {
        throw new AppError(...ErrorDefinitions.Http.Forbidden);
      }
    }
  }

  private async assertActiveSupplierBusiness(businessId: number) {
    const [row] = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          eq(businessProfiles.kind, "SUPPLIER"),
        ),
      )
      .limit(1);

    if (!row) throw new AppError("تامین‌کننده هدف یافت نشد یا غیرفعال است.", 404);
  }

  private async assertNotOwnBusiness(userId: number, businessId: number) {
    const [row] = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.ownerUserId, userId),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (row) {
      throw new AppError("نمی‌توانید برای کسب‌وکار خودتان درخواست ثبت کنید.", 400);
    }
  }

  async listMyOrders(userId: number, role?: "BUYER" | "SUPPLIER") {
    const ownedBusinesses = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(and(eq(businessProfiles.ownerUserId, userId), isNull(businessProfiles.deletedAt)));
    const businessIds = ownedBusinesses.map((b) => b.id);

    const ownershipFilter =
      role === "BUYER"
        ? eq(marketplaceOrders.requesterUserId, userId)
        : role === "SUPPLIER"
          ? businessIds.length
            ? inArray(marketplaceOrders.businessId, businessIds)
            : eq(marketplaceOrders.businessId, -1)
          : businessIds.length
            ? or(
                eq(marketplaceOrders.requesterUserId, userId),
                inArray(marketplaceOrders.businessId, businessIds),
              )
            : eq(marketplaceOrders.requesterUserId, userId);

    const rows = await this.db.instance
      .select({
        order: marketplaceOrders,
        requestTitle: marketplaceRequests.title,
        businessName: businessProfiles.name,
        businessSlug: businessProfiles.slug,
        businessContactPhone: businessProfiles.contactPhone,
      })
      .from(marketplaceOrders)
      .innerJoin(marketplaceRequests, eq(marketplaceOrders.requestId, marketplaceRequests.id))
      .innerJoin(businessProfiles, eq(marketplaceOrders.businessId, businessProfiles.id))
      .where(and(isNull(marketplaceOrders.deletedAt), ownershipFilter))
      .orderBy(desc(marketplaceOrders.createdAt));

    return rows.map((row) => ({
      ...row.order,
      requestTitle: row.requestTitle,
      business: {
        id: row.order.businessId,
        name: row.businessName,
        slug: row.businessSlug,
        contactPhone: row.businessContactPhone,
      },
      role: row.order.requesterUserId === userId ? ("BUYER" as const) : ("SUPPLIER" as const),
    }));
  }

  async getOrder(userId: number, orderId: number) {
    const order = await this.findOrderAccessibleByUser(userId, orderId);
    const [request] = await this.db.instance
      .select()
      .from(marketplaceRequests)
      .where(eq(marketplaceRequests.id, order.requestId))
      .limit(1);
    const [business] = await this.db.instance
      .select({
        id: businessProfiles.id,
        name: businessProfiles.name,
        slug: businessProfiles.slug,
        contactPhone: businessProfiles.contactPhone,
      })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, order.businessId))
      .limit(1);

    return {
      ...order,
      requestTitle: request?.title ?? null,
      request,
      business: business ?? null,
      role: order.requesterUserId === userId ? ("BUYER" as const) : ("SUPPLIER" as const),
    };
  }

  async updateOrderStatus(
    userId: number,
    orderId: number,
    status: "CONFIRMED" | "COMPLETED" | "CANCELLED",
  ) {
    const order = await this.findOrderAccessibleByUser(userId, orderId);
    const isBuyer = order.requesterUserId === userId;

    if (order.status === "COMPLETED" || order.status === "CANCELLED") {
      throw new AppError("این سفارش قابل تغییر وضعیت نیست.", 400);
    }

    if (status === "CONFIRMED") {
      if (isBuyer) throw new AppError("فقط تأمین‌کننده می‌تواند سفارش را تأیید کند.", 403);
      if (order.status !== "PENDING") throw new AppError("فقط سفارش‌های در انتظار قابل تأیید هستند.", 400);
    }

    if (status === "COMPLETED") {
      if (order.status !== "CONFIRMED" && order.status !== "PENDING") {
        throw new AppError("سفارش در وضعیت مناسب تکمیل نیست.", 400);
      }
    }

    if (status === "CANCELLED") {
      if (order.status === "COMPLETED") {
        throw new AppError("سفارش تکمیل‌شده قابل لغو نیست.", 400);
      }
    }

    await this.db.instance
      .update(marketplaceOrders)
      .set({ status })
      .where(eq(marketplaceOrders.id, orderId));

    const notifyUserId = isBuyer
      ? (
          await this.db.instance
            .select({ ownerUserId: businessProfiles.ownerUserId })
            .from(businessProfiles)
            .where(eq(businessProfiles.id, order.businessId))
            .limit(1)
        )[0]?.ownerUserId
      : order.requesterUserId;

    if (notifyUserId) {
      const labels = {
        CONFIRMED: "تأیید شد",
        COMPLETED: "تکمیل شد",
        CANCELLED: "لغو شد",
      } as const;
      void notificationServiceInstance.createForUser(notifyUserId, {
        type: "MARKETPLACE_PROPOSAL",
        title: "به‌روزرسانی سفارش",
        message: `وضعیت سفارش #${orderId} به «${labels[status]}» تغییر کرد.`,
        actionUrl: `/profile/orders`,
        metadata: { orderId, status },
      });
    }

    return this.getOrder(userId, orderId);
  }

  private async findOrderAccessibleByUser(userId: number, orderId: number) {
    const [order] = await this.db.instance
      .select()
      .from(marketplaceOrders)
      .where(and(eq(marketplaceOrders.id, orderId), isNull(marketplaceOrders.deletedAt)))
      .limit(1);

    if (!order) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    if (order.requesterUserId === userId) return order;

    const [owned] = await this.db.instance
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, order.businessId),
          eq(businessProfiles.ownerUserId, userId),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!owned) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }

    return order;
  }
}

export const marketplaceServiceInstance = new MarketplaceService(dbServiceInstance);
