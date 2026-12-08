import { and, asc, count, desc, eq, isNull } from "drizzle-orm";

import { ownerProductRegistrationMedia, ownerProductRegistrations, users } from "@/config";
import { createError, Errors, patchPayload, toDecimalString } from "@/common";
import { normalizeIranPhone } from "@/common/utils/phone";
import { DBService, dbServiceInstance } from "@/core";
import { LocationService, locationServiceInstance } from "@modules/location";
import { ownerProductServiceInstance } from "@modules/owner-product/owner-product.service";
import { shouldClearHarvestedAtForProcessStatus } from "@modules/owner-product/owner-product.dto";
import { harvestWindowDaysForStorage } from "@modules/owner-product/owner-product-harvest-window.utils";
import { preSaleDaysForStorage } from "@modules/owner-product/owner-product-pre-sale.utils";
import { videoServiceInstance } from "@modules/video";

import { AdminUtils } from "@modules/admin/admin.utils";
import { OWNER_PRODUCT_ADMIN_LIST_SELECT } from "@modules/owner-product/owner-product.constants";
import {
  listingExpiresAtFromPublish,
  listingVisibilityExpiredWhere,
  listingVisibilityWhere,
  withAdminListingVisibilityMeta,
} from "@modules/listing/listing-feed.utils";
import { fetchOwnerProductCoverMap, fetchOwnerProductMediaList } from "@modules/listing/listing-media.utils";
import { listingWindowDays, platformSettingsServiceInstance } from "@modules/platform-settings";

import type {
  AdminOwnerProductCreateBodyType,
  AdminOwnerProductListQueryType,
  AdminOwnerProductUpdateBodyType,
} from "@modules/admin/owner-products/admin-owner-product.dto";
import {
  resolveApprovalRejectReasonPatch,
  resolveApprovalStatusPatch,
  resolvePublishedAtOnApprove,
} from "@modules/admin/listings/admin-listing-approval.utils";
import { resolveOrCreateListingOwner } from "@modules/admin/listings/admin-listing-owner.utils";
import { assertPhoneNotBlocked } from "@modules/blocked-phone/blocked-phone.service";
import { buildAdminListingOwnerSearch } from "@modules/admin/listings/admin-listing-search.utils";
import { adminListingQueueOrder } from "@modules/admin/listings/admin-listing-order.utils";
import {
  adminActivePromotionOrder,
  enrichListingPromotion,
  expiredTimedPromotionClearPatch,
} from "@modules/listing-promotion";
import {
  notifyAdminListingChanged,
  notifyAdminListingCreated,
} from "@modules/admin/listings/admin-listing-notify.utils";

const SORT_MAP = {
  createdAt: ownerProductRegistrations.createdAt,
  id: ownerProductRegistrations.id,
  publishedAt: ownerProductRegistrations.publishedAt,
  approvalStatus: ownerProductRegistrations.approvalStatus,
} as const;

export class AdminOwnerProductService {
  constructor(
    private readonly db: DBService,
    private readonly location: LocationService,
  ) {}

  async find(query: AdminOwnerProductListQueryType) {
    const { page, limit, sort, order } = query;
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    const visibilityDays = listingWindowDays(expirySettings, "ownerProduct");
    const where = this.buildFilters(query, visibilityDays);
    const sortOrder = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(OWNER_PRODUCT_ADMIN_LIST_SELECT)
        .from(ownerProductRegistrations)
        .innerJoin(users, eq(ownerProductRegistrations.userId, users.id))
        .where(where)
        .orderBy(
          adminListingQueueOrder(ownerProductRegistrations.publishedAt, ownerProductRegistrations.approvalStatus),
          adminActivePromotionOrder(ownerProductRegistrations),
          sortOrder,
          desc(ownerProductRegistrations.id),
        )
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(ownerProductRegistrations)
        .innerJoin(users, eq(ownerProductRegistrations.userId, users.id))
        .where(where),
    ]);

    const labels = await this.location.getLabelsByCityIds(
      this.db.instance,
      data.map((r) => r.cityId).filter((id): id is number => id != null),
    );
    const now = new Date();

    return {
      data: data.map((row) => {
        const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
        return enrichListingPromotion(
          withAdminListingVisibilityMeta(
            {
              ...row,
              cityName: loc?.cityName ?? null,
              provinceId: loc?.provinceId ?? null,
              provinceName: loc?.provinceName ?? null,
            },
            visibilityDays,
            now,
          ),
        );
      }),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select(OWNER_PRODUCT_ADMIN_LIST_SELECT)
      .from(ownerProductRegistrations)
      .innerJoin(users, eq(ownerProductRegistrations.userId, users.id))
      .where(and(eq(ownerProductRegistrations.id, id), isNull(ownerProductRegistrations.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const [media, labels, video, expirySettings] = await Promise.all([
      fetchOwnerProductMediaList(this.db.instance, id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
      videoServiceInstance.getForEntity("OWNER_PRODUCT", id),
      platformSettingsServiceInstance.get("listing_expiry"),
    ]);

    const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
    return enrichListingPromotion(
      withAdminListingVisibilityMeta(
        {
          ...row,
          media,
          video,
          cityName: loc?.cityName ?? null,
          provinceId: loc?.provinceId ?? null,
          provinceName: loc?.provinceName ?? null,
        },
        listingWindowDays(expirySettings, "ownerProduct"),
      ),
    );
  }

  /** Aval-style admin create: show existing products for a phone before unlocking the form. */
  async findByOwnerPhone(phoneRaw: string) {
    const phone = normalizeIranPhone(phoneRaw);
    await assertPhoneNotBlocked(this.db.instance, phone);
    const [user] = await this.db.instance
      .select({
        id: users.id,
        phone: users.phone,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(users)
      .where(and(eq(users.phone, phone), isNull(users.deletedAt)))
      .limit(1);

    if (!user) {
      return { user: null, items: [] as Array<Record<string, unknown>> };
    }

    const rows = await this.db.instance
      .select({
        id: ownerProductRegistrations.id,
        title: ownerProductRegistrations.title,
        price: ownerProductRegistrations.price,
        weight: ownerProductRegistrations.weight,
        status: ownerProductRegistrations.status,
        approvalStatus: ownerProductRegistrations.approvalStatus,
        publishedAt: ownerProductRegistrations.publishedAt,
        createdAt: ownerProductRegistrations.createdAt,
        cityId: ownerProductRegistrations.cityId,
        processStatus: ownerProductRegistrations.processStatus,
      })
      .from(ownerProductRegistrations)
      .where(and(eq(ownerProductRegistrations.userId, user.id), isNull(ownerProductRegistrations.deletedAt)))
      .orderBy(desc(ownerProductRegistrations.createdAt))
      .limit(50);

    const [labels, covers] = await Promise.all([
      this.location.getLabelsByCityIds(
        this.db.instance,
        rows.map((r) => r.cityId).filter((id): id is number => id != null),
      ),
      fetchOwnerProductCoverMap(
        this.db.instance,
        rows.map((r) => r.id),
      ),
    ]);

    return {
      user,
      items: rows.map((row) => {
        const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
        return {
          ...row,
          coverImage: covers.get(row.id)?.filePath ?? null,
          cityName: loc?.cityName ?? null,
          provinceId: loc?.provinceId ?? null,
          provinceName: loc?.provinceName ?? null,
        };
      }),
    };
  }

  async create(data: AdminOwnerProductCreateBodyType, mediaPaths: string[], actorUserId: number) {
    const { userId: rawUserId, ownerPhone, ownerFirstName, ownerLastName, sendSms, expiresAt, ...product } = data;
    const userId = await resolveOrCreateListingOwner(this.db.instance, {
      userId: rawUserId,
      ownerPhone,
      ownerFirstName,
      ownerLastName,
    });
    const created = await ownerProductServiceInstance.create(userId, product, mediaPaths, actorUserId);
    const publishedAt = product.publishedAt ?? created.publishedAt ?? new Date();
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    // Admin create is publishing pipeline: approve/activate; respect scheduled publishedAt.
    await this.db.instance
      .update(ownerProductRegistrations)
      .set({
        approvalStatus: "APPROVED",
        status: "ACTIVE",
        publishedAt,
        expiresAt: expiresAt ?? listingExpiresAtFromPublish(publishedAt, listingWindowDays(expirySettings, "ownerProduct")),
        firstMessage: true,
        updatedAt: new Date(),
      })
      .where(eq(ownerProductRegistrations.id, created.id));
    await notifyAdminListingCreated({
      db: this.db.instance,
      userId,
      listingId: created.id,
      title: created.title ?? product.title,
      kind: "owner-product",
      sendSms,
      publishedAt: product.publishedAt ?? created.publishedAt ?? new Date(),
      contactPhone: product.phone ?? ownerPhone ?? null,
    });
    return this.findOne(created.id);
  }

  async update(id: number, data: AdminOwnerProductUpdateBodyType, actorUserId?: number) {
    await this.assertExists(id);

    const [before] = await this.db.instance
      .select({
        publishedAt: ownerProductRegistrations.publishedAt,
        expiresAt: ownerProductRegistrations.expiresAt,
        approvalStatus: ownerProductRegistrations.approvalStatus,
        processStatus: ownerProductRegistrations.processStatus,
        preSaleDays: ownerProductRegistrations.preSaleDays,
        harvestWindowDays: ownerProductRegistrations.harvestWindowDays,
        firstMessage: ownerProductRegistrations.firstMessage,
        userId: ownerProductRegistrations.userId,
        title: ownerProductRegistrations.title,
        promotionTier: ownerProductRegistrations.promotionTier,
        promotionUntil: ownerProductRegistrations.promotionUntil,
      })
      .from(ownerProductRegistrations)
      .where(eq(ownerProductRegistrations.id, id))
      .limit(1);

    const rejectReasonPatch = resolveApprovalRejectReasonPatch(
      data.approvalStatus,
      data.approvalRejectReason,
    );
    const statusPatch = resolveApprovalStatusPatch(data.approvalStatus, data.status);
    const publishedAtPatch = resolvePublishedAtOnApprove({
      approvalStatus: data.approvalStatus,
      publishedAt: data.publishedAt,
      before,
    });
    const publishedForExpiry = publishedAtPatch instanceof Date ? publishedAtPatch : before?.publishedAt ?? null;
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    const expiresAtPatch =
      data.expiresAt instanceof Date
        ? data.expiresAt
        : before?.expiresAt
          ? undefined
          : publishedForExpiry instanceof Date
            ? listingExpiresAtFromPublish(publishedForExpiry, listingWindowDays(expirySettings, "ownerProduct"))
            : undefined;

    const payload = patchPayload({
      title: data.title,
      description: data.description,
      phone: data.phone,
      categoryId: data.categoryId,
      cityId: data.cityId,
      price:
        data.isNegotiable === true
          ? "0"
          : data.price != null
            ? String(data.price)
            : undefined,
      weight: data.weight != null ? toDecimalString(data.weight, 3) : undefined,
      weightUnit: data.weightUnit,
      isFixedPrice: data.isFixedPrice,
      isNegotiable: data.isNegotiable,
      isExchangeable: data.isExchangeable,
      discount:
        data.isNegotiable === true
          ? null
          : data.discount != null
            ? String(data.discount)
            : data.isNegotiable === false
              ? null
              : undefined,
      latitude: data.latitude != null ? String(data.latitude) : undefined,
      longitude: data.longitude != null ? String(data.longitude) : undefined,
      address: data.address,
      district: data.district,
      plantedAt: data.plantedAt,
      harvestedAt:
        data.processStatus !== undefined &&
        shouldClearHarvestedAtForProcessStatus(data.processStatus)
          ? null
          : data.harvestedAt,
      processStatus: data.processStatus,
      preSaleDays:
        data.processStatus !== undefined || data.preSaleDays !== undefined
          ? preSaleDaysForStorage(
              data.processStatus ?? before?.processStatus,
              data.preSaleDays ?? before?.preSaleDays,
            )
          : undefined,
      harvestWindowDays:
        data.processStatus !== undefined || data.harvestWindowDays !== undefined
          ? harvestWindowDaysForStorage(
              data.processStatus ?? before?.processStatus,
              data.harvestWindowDays !== undefined ? data.harvestWindowDays : before?.harvestWindowDays,
            )
          : undefined,
      userId: data.userId,
      approvalStatus: data.approvalStatus,
      approvalRejectReason: rejectReasonPatch,
      status: statusPatch,
      publishedAt: publishedAtPatch,
      expiresAt: expiresAtPatch,
    });

    // Bring-to-top (publishedAt bump) must not revive an expired upgrade — detach it.
    if (publishedAtPatch != null) {
      const expiredPromoClear = expiredTimedPromotionClearPatch(
        before?.promotionTier,
        before?.promotionUntil,
      );
      if (expiredPromoClear) Object.assign(payload, expiredPromoClear);
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(ownerProductRegistrations).set(payload).where(eq(ownerProductRegistrations.id, id));
    }

    if (data.videoPublicId) {
      let uploaderUserId = actorUserId;
      if (uploaderUserId == null) {
        const [owner] = await this.db.instance
          .select({ userId: ownerProductRegistrations.userId })
          .from(ownerProductRegistrations)
          .where(eq(ownerProductRegistrations.id, id))
          .limit(1);
        uploaderUserId = owner?.userId;
      }

      if (uploaderUserId != null) {
        await videoServiceInstance.linkToEntity(
          this.db.instance,
          uploaderUserId,
          data.videoPublicId,
          "OWNER_PRODUCT",
          id,
        );
      }
    }

    const patched = Object.keys(payload).length > 0;
    const statusChanged =
      data.approvalStatus != null && data.approvalStatus !== before?.approvalStatus;
    // Video-only PATCH must not notify — admin media attach is silent for the owner.
    if (patched || statusChanged) {
      const ownerUserId = data.userId ?? before?.userId;
      const title = data.title ?? before?.title ?? "";
      if (ownerUserId != null) {
        await notifyAdminListingChanged({
          userId: ownerUserId,
          listingId: id,
          title,
          kind: "owner-product",
          approvalStatus: data.approvalStatus ?? before?.approvalStatus,
          previousApprovalStatus: before?.approvalStatus,
          rejectReason: data.approvalRejectReason,
          isFirstTime: !before?.firstMessage,
        });
      }
    }

    return this.findOne(id);
  }

  async addMedia(id: number, mediaPaths: string[]) {
    await this.assertExists(id);
    if (!mediaPaths.length) return this.findOne(id);
    const existing = await fetchOwnerProductMediaList(this.db.instance, id);
    const nextSortOrder = existing.length;
    await this.db.instance.insert(ownerProductRegistrationMedia).values(
      mediaPaths.map((filePath, index) => ({
        registrationId: id,
        filePath,
        mediaKind: "IMAGE" as const,
        sortOrder: nextSortOrder + index,
      })),
    );
    return this.findOne(id);
  }

  async removeMedia(id: number, mediaId: number) {
    await this.assertExists(id);
    await this.db.instance
      .delete(ownerProductRegistrationMedia)
      .where(and(eq(ownerProductRegistrationMedia.id, mediaId), eq(ownerProductRegistrationMedia.registrationId, id)));
    return this.findOne(id);
  }

  async setCover(id: number, mediaId: number) {
    await this.assertExists(id);
    const media = await fetchOwnerProductMediaList(this.db.instance, id);
    const target = media.find((item) => item.id === mediaId);
    if (!target) throw createError(Errors.NotFound);
    const sorted = [target, ...media.filter((item) => item.id !== mediaId)];
    for (let index = 0; index < sorted.length; index += 1) {
      const item = sorted[index];
      if (!item.id) continue;
      await this.db.instance
        .update(ownerProductRegistrationMedia)
        .set({ sortOrder: index })
        .where(eq(ownerProductRegistrationMedia.id, item.id));
    }
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance
      .update(ownerProductRegistrations)
      .set({ deletedAt: new Date(), status: "INACTIVE" })
      .where(eq(ownerProductRegistrations.id, id));
    return { id, deleted: true };
  }

  private buildFilters(query: AdminOwnerProductListQueryType, visibilityDays: number) {
    const { search, approvalStatus, status, categoryId, cityId, userId, expiry } = query;
    const now = new Date();
    const expiryFilter =
      expiry === "active"
        ? listingVisibilityWhere(
            ownerProductRegistrations.publishedAt,
            visibilityDays,
            now,
            ownerProductRegistrations.expiresAt,
          )
        : expiry === "expired"
          ? listingVisibilityExpiredWhere(
              ownerProductRegistrations.publishedAt,
              visibilityDays,
              now,
              ownerProductRegistrations.expiresAt,
            )
          : undefined;

    return and(
      isNull(ownerProductRegistrations.deletedAt),
      approvalStatus ? eq(ownerProductRegistrations.approvalStatus, approvalStatus) : undefined,
      status ? eq(ownerProductRegistrations.status, status) : undefined,
      categoryId ? eq(ownerProductRegistrations.categoryId, categoryId) : undefined,
      cityId ? eq(ownerProductRegistrations.cityId, cityId) : undefined,
      userId ? eq(ownerProductRegistrations.userId, userId) : undefined,
      expiryFilter,
      buildAdminListingOwnerSearch(
        search,
        ownerProductRegistrations.title,
        ownerProductRegistrations.description,
        ownerProductRegistrations.orderCode,
      ),
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: ownerProductRegistrations.id })
      .from(ownerProductRegistrations)
      .where(and(eq(ownerProductRegistrations.id, id), isNull(ownerProductRegistrations.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }
}

export const adminOwnerProductService = new AdminOwnerProductService(dbServiceInstance, locationServiceInstance);
