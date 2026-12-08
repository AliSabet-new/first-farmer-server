import { and, asc, count, desc, eq, isNull } from "drizzle-orm";

import { categories, classifiedListingMedia, classifiedListings, users } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { normalizeIranPhone } from "@/common/utils/phone";
import { DBService, dbServiceInstance } from "@/core";
import { LocationService, locationServiceInstance } from "@modules/location";
import { classifiedListingServiceInstance } from "@modules/classified-listing/classified-listing.service";
import {
  listingExpiresAtFromPublish,
  listingVisibilityExpiredWhere,
  listingVisibilityWhere,
  withAdminListingVisibilityMeta,
} from "@modules/listing/listing-feed.utils";
import { listingWindowDays, platformSettingsServiceInstance } from "@modules/platform-settings";
import { videoServiceInstance } from "@modules/video";

import { AdminUtils } from "@modules/admin/admin.utils";
import { CLASSIFIED_ADMIN_LIST_SELECT } from "@modules/classified-listing/classified-listing.constants";
import { fetchClassifiedCoverMap, fetchClassifiedMediaList } from "@modules/listing/listing-media.utils";

import type {
  AdminClassifiedCreateBodyType,
  AdminClassifiedListQueryType,
  AdminClassifiedUpdateBodyType,
} from "@modules/admin/classified-listings/admin-classified-listing.dto";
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
  createdAt: classifiedListings.createdAt,
  id: classifiedListings.id,
  publishedAt: classifiedListings.publishedAt,
  approvalStatus: classifiedListings.approvalStatus,
} as const;

export class AdminClassifiedListingService {
  constructor(
    private readonly db: DBService,
    private readonly location: LocationService,
  ) {}

  async find(query: AdminClassifiedListQueryType) {
    const { page, limit, sort, order } = query;
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    const visibilityDays = listingWindowDays(expirySettings, "classified");
    const where = this.buildFilters(query, visibilityDays);
    const sortOrder = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(CLASSIFIED_ADMIN_LIST_SELECT)
        .from(classifiedListings)
        .innerJoin(users, eq(classifiedListings.userId, users.id))
        .leftJoin(categories, eq(classifiedListings.categoryId, categories.id))
        .where(where)
        .orderBy(
          adminListingQueueOrder(classifiedListings.publishedAt, classifiedListings.approvalStatus),
          adminActivePromotionOrder(classifiedListings),
          sortOrder,
          desc(classifiedListings.id),
        )
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: count() })
        .from(classifiedListings)
        .innerJoin(users, eq(classifiedListings.userId, users.id))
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
              categoryName: null as string | null,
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
      .select(CLASSIFIED_ADMIN_LIST_SELECT)
      .from(classifiedListings)
      .innerJoin(users, eq(classifiedListings.userId, users.id))
      .where(and(eq(classifiedListings.id, id), isNull(classifiedListings.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const [media, labels, video, expirySettings] = await Promise.all([
      fetchClassifiedMediaList(this.db.instance, id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
      videoServiceInstance.getForEntity("CLASSIFIED", id),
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
        listingWindowDays(expirySettings, "classified"),
      ),
    );
  }

  /** Aval-style admin create: show existing ads for a phone before unlocking the form. */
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
        id: classifiedListings.id,
        title: classifiedListings.title,
        price: classifiedListings.price,
        listingType: classifiedListings.listingType,
        status: classifiedListings.status,
        approvalStatus: classifiedListings.approvalStatus,
        publishedAt: classifiedListings.publishedAt,
        createdAt: classifiedListings.createdAt,
        cityId: classifiedListings.cityId,
      })
      .from(classifiedListings)
      .where(and(eq(classifiedListings.userId, user.id), isNull(classifiedListings.deletedAt)))
      .orderBy(desc(classifiedListings.createdAt))
      .limit(50);

    const [labels, covers] = await Promise.all([
      this.location.getLabelsByCityIds(
        this.db.instance,
        rows.map((r) => r.cityId).filter((id): id is number => id != null),
      ),
      fetchClassifiedCoverMap(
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

  async create(data: AdminClassifiedCreateBodyType, mediaPaths: string[], actorUserId: number) {
    const { userId: rawUserId, ownerPhone, ownerFirstName, ownerLastName, sendSms, expiresAt, ...listing } = data;
    const userId = await resolveOrCreateListingOwner(this.db.instance, {
      userId: rawUserId,
      ownerPhone,
      ownerFirstName,
      ownerLastName,
    });
    const created = await classifiedListingServiceInstance.create(userId, listing, mediaPaths, actorUserId);
    const publishedAt = listing.publishedAt ?? created.publishedAt ?? new Date();
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    // Admin create is publishing pipeline: approve/activate; respect scheduled publishedAt.
    await this.db.instance
      .update(classifiedListings)
      .set({
        approvalStatus: "APPROVED",
        status: "ACTIVE",
        publishedAt,
        expiresAt: expiresAt ?? listingExpiresAtFromPublish(publishedAt, listingWindowDays(expirySettings, "classified")),
        firstMessage: true,
        updatedAt: new Date(),
      })
      .where(eq(classifiedListings.id, created.id));
    await notifyAdminListingCreated({
      db: this.db.instance,
      userId,
      listingId: created.id,
      title: created.title ?? listing.title,
      kind: "classified",
      sendSms,
      publishedAt: listing.publishedAt ?? created.publishedAt ?? new Date(),
      contactPhone: listing.contactPhone ?? ownerPhone ?? null,
    });
    return this.findOne(created.id);
  }

  async update(id: number, data: AdminClassifiedUpdateBodyType, actorUserId?: number) {
    await this.assertExists(id);

    const [before] = await this.db.instance
      .select({
        publishedAt: classifiedListings.publishedAt,
        expiresAt: classifiedListings.expiresAt,
        approvalStatus: classifiedListings.approvalStatus,
        firstMessage: classifiedListings.firstMessage,
        userId: classifiedListings.userId,
        title: classifiedListings.title,
        promotionTier: classifiedListings.promotionTier,
        promotionUntil: classifiedListings.promotionUntil,
      })
      .from(classifiedListings)
      .where(eq(classifiedListings.id, id))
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
            ? listingExpiresAtFromPublish(publishedForExpiry, listingWindowDays(expirySettings, "classified"))
            : undefined;

    const payload = patchPayload({
      title: data.title,
      description: data.description,
      listingType: data.listingType,
      price:
        data.isNegotiable === true
          ? null
          : data.price != null
            ? String(data.price)
            : undefined,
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
      contactPhone: data.contactPhone,
      provinceId: data.provinceId,
      cityId: data.cityId,
      categoryId: data.categoryId,
      latitude: data.latitude != null ? String(data.latitude) : undefined,
      longitude: data.longitude != null ? String(data.longitude) : undefined,
      address: data.address,
      district: data.district,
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
      await this.db.instance.update(classifiedListings).set(payload).where(eq(classifiedListings.id, id));
    }

    if (data.videoPublicId) {
      let uploaderUserId = actorUserId;
      if (uploaderUserId == null) {
        const [owner] = await this.db.instance
          .select({ userId: classifiedListings.userId })
          .from(classifiedListings)
          .where(eq(classifiedListings.id, id))
          .limit(1);
        uploaderUserId = owner?.userId;
      }

      if (uploaderUserId != null) {
        await videoServiceInstance.linkToEntity(
          this.db.instance,
          uploaderUserId,
          data.videoPublicId,
          "CLASSIFIED",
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
          kind: "classified",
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
    const existing = await fetchClassifiedMediaList(this.db.instance, id);
    const nextSortOrder = existing.length;
    await this.db.instance.insert(classifiedListingMedia).values(
      mediaPaths.map((filePath, index) => ({
        listingId: id,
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
      .delete(classifiedListingMedia)
      .where(and(eq(classifiedListingMedia.id, mediaId), eq(classifiedListingMedia.listingId, id)));
    return this.findOne(id);
  }

  async setCover(id: number, mediaId: number) {
    await this.assertExists(id);
    const media = await fetchClassifiedMediaList(this.db.instance, id);
    const target = media.find((item) => item.id === mediaId);
    if (!target) throw createError(Errors.NotFound);
    const sorted = [target, ...media.filter((item) => item.id !== mediaId)];
    for (let index = 0; index < sorted.length; index += 1) {
      const item = sorted[index];
      if (!item.id) continue;
      await this.db.instance
        .update(classifiedListingMedia)
        .set({ sortOrder: index })
        .where(eq(classifiedListingMedia.id, item.id));
    }
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance
      .update(classifiedListings)
      .set({ deletedAt: new Date(), status: "INACTIVE" })
      .where(eq(classifiedListings.id, id));
    return { id, deleted: true };
  }

  private buildFilters(query: AdminClassifiedListQueryType, visibilityDays: number) {
    const { search, approvalStatus, status, categoryId, cityId, provinceId, userId, listingType, expiry } =
      query;
    const now = new Date();
    const expiryFilter =
      expiry === "active"
        ? listingVisibilityWhere(
            classifiedListings.publishedAt,
            visibilityDays,
            now,
            classifiedListings.expiresAt,
          )
        : expiry === "expired"
          ? listingVisibilityExpiredWhere(
              classifiedListings.publishedAt,
              visibilityDays,
              now,
              classifiedListings.expiresAt,
            )
          : undefined;

    return and(
      isNull(classifiedListings.deletedAt),
      approvalStatus ? eq(classifiedListings.approvalStatus, approvalStatus) : undefined,
      status ? eq(classifiedListings.status, status) : undefined,
      categoryId ? eq(classifiedListings.categoryId, categoryId) : undefined,
      cityId ? eq(classifiedListings.cityId, cityId) : undefined,
      provinceId ? eq(classifiedListings.provinceId, provinceId) : undefined,
      userId ? eq(classifiedListings.userId, userId) : undefined,
      listingType ? eq(classifiedListings.listingType, listingType) : undefined,
      expiryFilter,
      buildAdminListingOwnerSearch(
        search,
        classifiedListings.title,
        classifiedListings.description,
        classifiedListings.orderCode,
      ),
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: classifiedListings.id })
      .from(classifiedListings)
      .where(and(eq(classifiedListings.id, id), isNull(classifiedListings.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }
}

export const adminClassifiedListingService = new AdminClassifiedListingService(
  dbServiceInstance,
  locationServiceInstance,
);
