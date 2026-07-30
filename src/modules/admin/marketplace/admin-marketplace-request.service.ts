import type { AnyColumn } from "drizzle-orm";
import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import {
  businessProfiles,
  cities,
  marketplaceProposals,
  marketplaceRequests,
  provinces,
  users,
} from "@/config";
import { createError, Errors, toPublicStoragePath } from "@/common";
import { DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { marketplaceServiceInstance } from "@modules/marketplace/marketplace.service";
import {
  computeRemainingMarketplaceQuantity,
  getAcceptedMarketplaceQuantity,
} from "@modules/marketplace/marketplace-fulfillment.utils";
import { AdminUtils } from "@modules/admin/admin.utils";

import type {
  AdminMarketplaceRequestApprovalBodyType,
  AdminMarketplaceRequestListQueryType,
} from "@modules/admin/marketplace/admin-marketplace-request.dto";

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: marketplaceRequests.createdAt,
  id: marketplaceRequests.id,
  status: marketplaceRequests.status,
  approvalStatus: marketplaceRequests.approvalStatus,
};

export class AdminMarketplaceRequestService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminMarketplaceRequestListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: marketplaceRequests.id,
          title: marketplaceRequests.title,
          productType: marketplaceRequests.productType,
          quantity: marketplaceRequests.quantity,
          unit: marketplaceRequests.unit,
          status: marketplaceRequests.status,
          approvalStatus: marketplaceRequests.approvalStatus,
          visibility: marketplaceRequests.visibility,
          provinceId: marketplaceRequests.provinceId,
          cityId: marketplaceRequests.cityId,
          expiresAt: marketplaceRequests.expiresAt,
          createdAt: marketplaceRequests.createdAt,
          requesterUserId: marketplaceRequests.requesterUserId,
          userPhone: users.phone,
          userFirstName: users.firstName,
          userLastName: users.lastName,
          provinceName: provinces.name,
          cityName: cities.name,
        })
        .from(marketplaceRequests)
        .leftJoin(users, eq(marketplaceRequests.requesterUserId, users.id))
        .leftJoin(provinces, eq(marketplaceRequests.provinceId, provinces.id))
        .leftJoin(cities, eq(marketplaceRequests.cityId, cities.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(marketplaceRequests)
        .leftJoin(users, eq(marketplaceRequests.requesterUserId, users.id))
        .where(where),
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
        request: marketplaceRequests,
        userPhone: users.phone,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        provinceName: provinces.name,
        cityName: cities.name,
      })
      .from(marketplaceRequests)
      .leftJoin(users, eq(marketplaceRequests.requesterUserId, users.id))
      .leftJoin(provinces, eq(marketplaceRequests.provinceId, provinces.id))
      .leftJoin(cities, eq(marketplaceRequests.cityId, cities.id))
      .where(and(eq(marketplaceRequests.id, id), isNull(marketplaceRequests.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const proposals = await this.db.instance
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
      .where(and(eq(marketplaceProposals.requestId, id), isNull(marketplaceProposals.deletedAt)))
      .orderBy(desc(marketplaceProposals.createdAt));

    const acceptedQuantity = await getAcceptedMarketplaceQuantity(this.db.instance, id);

    return {
      ...row.request,
      referenceImagePath:
        toPublicStoragePath(row.request.referenceImagePath) ?? row.request.referenceImagePath,
      provinceName: row.provinceName ?? null,
      cityName: row.cityName ?? null,
      userPhone: row.userPhone,
      userName: [row.userFirstName, row.userLastName].filter(Boolean).join(" ") || null,
      acceptedQuantity,
      remainingQuantity: computeRemainingMarketplaceQuantity(row.request.quantity, acceptedQuantity),
      proposals: proposals.map((proposal) => ({
        ...proposal,
        business: {
          id: proposal.businessId,
          name: proposal.businessName,
          slug: proposal.businessSlug,
        },
      })),
    };
  }

  async review(id: number, adminUserId: number, body: AdminMarketplaceRequestApprovalBodyType) {
    const [existing] = await this.db.instance
      .select()
      .from(marketplaceRequests)
      .where(and(eq(marketplaceRequests.id, id), isNull(marketplaceRequests.deletedAt)))
      .limit(1);

    if (!existing) throw createError(Errors.NotFound);

    if (existing.approvalStatus === body.approvalStatus) {
      return this.findOne(id);
    }

    await this.db.instance
      .update(marketplaceRequests)
      .set({ approvalStatus: body.approvalStatus })
      .where(eq(marketplaceRequests.id, id));

    if (body.approvalStatus === "APPROVED") {
      void notificationServiceInstance.createForUser(existing.requesterUserId, {
        type: "MARKETPLACE_REQUEST",
        title: "درخواست تأمین تأیید شد",
        message: `درخواست «${existing.title}» تأیید شد و برای تأمین‌کنندگان ارسال می‌شود.`,
        actionUrl: `/profile/requests/${id}`,
        metadata: { requestId: id, approvalStatus: "APPROVED", reviewedBy: adminUserId },
      });
      void marketplaceServiceInstance.notifySuppliersAfterApproval(id);
    } else {
      void notificationServiceInstance.createForUser(existing.requesterUserId, {
        type: "MARKETPLACE_REQUEST",
        title: "درخواست تأمین رد شد",
        message: body.note?.trim()
          ? `درخواست «${existing.title}» رد شد: ${body.note.trim()}`
          : `درخواست «${existing.title}» رد شد.`,
        actionUrl: `/profile/requests/${id}`,
        metadata: { requestId: id, approvalStatus: "REJECTED", reviewedBy: adminUserId },
      });
    }

    return this.findOne(id);
  }

  private buildFilters(query: AdminMarketplaceRequestListQueryType) {
    return and(
      isNull(marketplaceRequests.deletedAt),
      query.approvalStatus ? eq(marketplaceRequests.approvalStatus, query.approvalStatus) : undefined,
      query.status ? eq(marketplaceRequests.status, query.status) : undefined,
      query.search
        ? or(
            like(marketplaceRequests.title, `%${query.search}%`),
            like(marketplaceRequests.productType, `%${query.search}%`),
            like(users.phone, `%${query.search}%`),
          )
        : undefined,
    );
  }
}

export const adminMarketplaceRequestService = new AdminMarketplaceRequestService(dbServiceInstance);
