import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { categories, classifiedListingMedia, classifiedListings, users } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { normalizeIranPhone } from "@/common/utils/phone";
import { DBService, dbServiceInstance } from "@/core";
import { LocationService, locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { classifiedListingServiceInstance } from "@modules/classified-listing/classified-listing.service";
import { videoServiceInstance } from "@modules/video";

import { AdminUtils } from "@modules/admin/admin.utils";
import { CLASSIFIED_ADMIN_LIST_SELECT } from "@modules/classified-listing/classified-listing.constants";
import { resolveSanitizedListingAttributes } from "@modules/category/category-attribute-fields.resolver";
import { fetchClassifiedCoverMap, fetchClassifiedMediaList } from "@modules/listing/listing-media.utils";

import type {
  AdminClassifiedCreateBodyType,
  AdminClassifiedListQueryType,
  AdminClassifiedUpdateBodyType,
} from "@modules/admin/classified-listings/admin-classified-listing.dto";
import {
  resolveApprovalRejectReasonPatch,
  resolveApprovalStatusPatch,
} from "@modules/admin/listings/admin-listing-approval.utils";
import { resolveOrCreateListingOwner } from "@modules/admin/listings/admin-listing-owner.utils";
import { maybeSendAdminListingCreatedSms } from "@modules/admin/listings/admin-listing-sms.utils";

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
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(CLASSIFIED_ADMIN_LIST_SELECT)
        .from(classifiedListings)
        .innerJoin(users, eq(classifiedListings.userId, users.id))
        .leftJoin(categories, eq(classifiedListings.categoryId, categories.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(classifiedListings).where(where),
    ]);

    const labels = await this.location.getLabelsByCityIds(
      this.db.instance,
      data.map((r) => r.cityId).filter((id): id is number => id != null),
    );

    return {
      data: data.map((row) => {
        const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
        return {
          ...row,
          categoryName: null as string | null,
          cityName: loc?.cityName ?? null,
          provinceName: loc?.provinceName ?? null,
        };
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

    const [media, labels, video] = await Promise.all([
      fetchClassifiedMediaList(this.db.instance, id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
      videoServiceInstance.getForEntity("CLASSIFIED", id),
    ]);

    const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
    return { ...row, media, video, cityName: loc?.cityName ?? null, provinceName: loc?.provinceName ?? null };
  }

  /** Aval-style admin create: show existing ads for a phone before unlocking the form. */
  async findByOwnerPhone(phoneRaw: string) {
    const phone = normalizeIranPhone(phoneRaw);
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
          provinceName: loc?.provinceName ?? null,
        };
      }),
    };
  }

  async create(data: AdminClassifiedCreateBodyType, mediaPaths: string[], actorUserId: number) {
    const { userId: rawUserId, ownerPhone, ownerFirstName, ownerLastName, sendSms, ...listing } = data;
    const userId = await resolveOrCreateListingOwner(this.db.instance, {
      userId: rawUserId,
      ownerPhone,
      ownerFirstName,
      ownerLastName,
    });
    const created = await classifiedListingServiceInstance.create(userId, listing, mediaPaths, actorUserId);
    // Admin create is publishing pipeline: approve/activate; respect scheduled publishedAt.
    await this.db.instance
      .update(classifiedListings)
      .set({
        approvalStatus: "APPROVED",
        status: "ACTIVE",
        publishedAt: listing.publishedAt ?? created.publishedAt ?? new Date(),
        updatedAt: new Date(),
      })
      .where(eq(classifiedListings.id, created.id));
    await maybeSendAdminListingCreatedSms({
      db: this.db.instance,
      userId,
      listingId: created.id,
      title: created.title ?? listing.title,
      kind: "classified",
      sendSms,
    });
    return this.findOne(created.id);
  }

  async update(id: number, data: AdminClassifiedUpdateBodyType, actorUserId?: number) {
    await this.assertExists(id);

    const rejectReasonPatch = resolveApprovalRejectReasonPatch(
      data.approvalStatus,
      data.approvalRejectReason,
    );
    const statusPatch = resolveApprovalStatusPatch(data.approvalStatus, data.status);

    let attributesPatch: Record<string, unknown> | null | undefined = data.attributes;
    if (data.attributes !== undefined || data.categoryId != null) {
      const [current] = await this.db.instance
        .select({
          categoryId: classifiedListings.categoryId,
          attributes: classifiedListings.attributes,
        })
        .from(classifiedListings)
        .where(eq(classifiedListings.id, id))
        .limit(1);

      const categoryId = data.categoryId ?? current?.categoryId;
      if (categoryId != null) {
        attributesPatch = await resolveSanitizedListingAttributes(this.db.instance, {
          domain: "CLASSIFIED",
          categoryId,
          attributes: data.attributes,
          existingAttributes: current?.attributes as Record<string, unknown> | null,
        });
      }
    }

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
      attributes: attributesPatch,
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
      publishedAt: data.publishedAt,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(classifiedListings).set(payload).where(eq(classifiedListings.id, id));
    }

    if (data.approvalStatus === "APPROVED" && payload.publishedAt === undefined) {
      const [current] = await this.db.instance
        .select({ publishedAt: classifiedListings.publishedAt })
        .from(classifiedListings)
        .where(eq(classifiedListings.id, id))
        .limit(1);
      if (current && !current.publishedAt) {
        await this.db.instance
          .update(classifiedListings)
          .set({ publishedAt: new Date(), updatedAt: new Date() })
          .where(eq(classifiedListings.id, id));
      }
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

    if (data.approvalStatus === "APPROVED" || data.approvalStatus === "REJECTED") {
      const [owner] = await this.db.instance
        .select({ userId: classifiedListings.userId, title: classifiedListings.title })
        .from(classifiedListings)
        .where(eq(classifiedListings.id, id))
        .limit(1);

      if (owner) {
        const rejectReason = data.approvalRejectReason?.trim();
        void notificationServiceInstance.createForUser(owner.userId, {
          type: data.approvalStatus === "APPROVED" ? "LISTING_APPROVAL" : "SYSTEM",
          title: data.approvalStatus === "APPROVED" ? "آگهی شما تایید شد" : "آگهی شما رد شد",
          message:
            data.approvalStatus === "APPROVED"
              ? `آگهی «${owner.title}» توسط ادمین تأیید شد.`
              : `آگهی «${owner.title}» تایید نشد.${rejectReason ? `\nدلیل: ${rejectReason}` : ""}`,
          actionUrl: `/profile/ads/${id}`,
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

  private buildFilters(query: AdminClassifiedListQueryType) {
    const { search, approvalStatus, status, categoryId, cityId, provinceId, userId, listingType } = query;

    return and(
      isNull(classifiedListings.deletedAt),
      approvalStatus ? eq(classifiedListings.approvalStatus, approvalStatus) : undefined,
      status ? eq(classifiedListings.status, status) : undefined,
      categoryId ? eq(classifiedListings.categoryId, categoryId) : undefined,
      cityId ? eq(classifiedListings.cityId, cityId) : undefined,
      provinceId ? eq(classifiedListings.provinceId, provinceId) : undefined,
      userId ? eq(classifiedListings.userId, userId) : undefined,
      listingType ? eq(classifiedListings.listingType, listingType) : undefined,
      search
        ? or(like(classifiedListings.title, `%${search}%`), like(classifiedListings.description, `%${search}%`))
        : undefined,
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
