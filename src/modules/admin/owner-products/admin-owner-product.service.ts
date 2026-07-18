import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { ownerProductRegistrationMedia, ownerProductRegistrations, users } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { normalizeIranPhone } from "@/common/utils/phone";
import { DBService, dbServiceInstance } from "@/core";
import { LocationService, locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { ownerProductServiceInstance } from "@modules/owner-product/owner-product.service";
import { shouldClearHarvestedAtForProcessStatus } from "@modules/owner-product/owner-product.dto";
import { videoServiceInstance } from "@modules/video";

import { AdminUtils } from "@modules/admin/admin.utils";
import { OWNER_PRODUCT_ADMIN_LIST_SELECT } from "@modules/owner-product/owner-product.constants";
import { resolveSanitizedListingAttributes } from "@modules/category/category-attribute-fields.resolver";
import { fetchOwnerProductCoverMap, fetchOwnerProductMediaList } from "@modules/listing/listing-media.utils";

import type {
  AdminOwnerProductCreateBodyType,
  AdminOwnerProductListQueryType,
  AdminOwnerProductUpdateBodyType,
} from "@modules/admin/owner-products/admin-owner-product.dto";
import {
  resolveApprovalRejectReasonPatch,
  resolveApprovalStatusPatch,
} from "@modules/admin/listings/admin-listing-approval.utils";
import { resolveOrCreateListingOwner } from "@modules/admin/listings/admin-listing-owner.utils";
import { maybeSendAdminListingCreatedSms } from "@modules/admin/listings/admin-listing-sms.utils";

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
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(OWNER_PRODUCT_ADMIN_LIST_SELECT)
        .from(ownerProductRegistrations)
        .innerJoin(users, eq(ownerProductRegistrations.userId, users.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(ownerProductRegistrations).where(where),
    ]);

    const labels = await this.location.getLabelsByCityIds(
      this.db.instance,
      data.map((r) => r.cityId).filter((id): id is number => id != null),
    );

    return {
      data: data.map((row) => {
        const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
        return { ...row, cityName: loc?.cityName ?? null, provinceName: loc?.provinceName ?? null };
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

    const [media, labels, video] = await Promise.all([
      fetchOwnerProductMediaList(this.db.instance, id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
      videoServiceInstance.getForEntity("OWNER_PRODUCT", id),
    ]);

    const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
    return { ...row, media, video, cityName: loc?.cityName ?? null, provinceName: loc?.provinceName ?? null };
  }

  /** Aval-style admin create: show existing products for a phone before unlocking the form. */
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
          provinceName: loc?.provinceName ?? null,
        };
      }),
    };
  }

  async create(data: AdminOwnerProductCreateBodyType, mediaPaths: string[], actorUserId: number) {
    const { userId: rawUserId, ownerPhone, ownerFirstName, ownerLastName, sendSms, ...product } = data;
    const userId = await resolveOrCreateListingOwner(this.db.instance, {
      userId: rawUserId,
      ownerPhone,
      ownerFirstName,
      ownerLastName,
    });
    const created = await ownerProductServiceInstance.create(userId, product, mediaPaths, actorUserId);
    // Admin create is publishing pipeline: approve/activate; respect scheduled publishedAt.
    await this.db.instance
      .update(ownerProductRegistrations)
      .set({
        approvalStatus: "APPROVED",
        status: "ACTIVE",
        publishedAt: product.publishedAt ?? created.publishedAt ?? new Date(),
        updatedAt: new Date(),
      })
      .where(eq(ownerProductRegistrations.id, created.id));
    await maybeSendAdminListingCreatedSms({
      db: this.db.instance,
      userId,
      listingId: created.id,
      title: created.title ?? product.title,
      kind: "owner-product",
      sendSms,
    });
    return this.findOne(created.id);
  }

  async update(id: number, data: AdminOwnerProductUpdateBodyType, actorUserId?: number) {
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
          categoryId: ownerProductRegistrations.categoryId,
          attributes: ownerProductRegistrations.attributes,
        })
        .from(ownerProductRegistrations)
        .where(eq(ownerProductRegistrations.id, id))
        .limit(1);

      const categoryId = data.categoryId ?? current?.categoryId;
      if (categoryId != null) {
        attributesPatch = await resolveSanitizedListingAttributes(this.db.instance, {
          domain: "OWNER_PRODUCT",
          categoryId,
          attributes: data.attributes,
          existingAttributes: current?.attributes as Record<string, unknown> | null,
        });
      }
    }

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
      weight: data.weight != null ? String(data.weight) : undefined,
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
      attributes: attributesPatch,
      userId: data.userId,
      approvalStatus: data.approvalStatus,
      approvalRejectReason: rejectReasonPatch,
      status: statusPatch,
      publishedAt: data.publishedAt,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(ownerProductRegistrations).set(payload).where(eq(ownerProductRegistrations.id, id));
    }

    if (data.approvalStatus === "APPROVED" && payload.publishedAt === undefined) {
      const [current] = await this.db.instance
        .select({ publishedAt: ownerProductRegistrations.publishedAt })
        .from(ownerProductRegistrations)
        .where(eq(ownerProductRegistrations.id, id))
        .limit(1);
      if (current && !current.publishedAt) {
        await this.db.instance
          .update(ownerProductRegistrations)
          .set({ publishedAt: new Date(), updatedAt: new Date() })
          .where(eq(ownerProductRegistrations.id, id));
      }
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

    if (data.approvalStatus === "APPROVED" || data.approvalStatus === "REJECTED") {
      const [owner] = await this.db.instance
        .select({ userId: ownerProductRegistrations.userId, title: ownerProductRegistrations.title })
        .from(ownerProductRegistrations)
        .where(eq(ownerProductRegistrations.id, id))
        .limit(1);

      if (owner) {
        const rejectReason = data.approvalRejectReason?.trim();
        void notificationServiceInstance.createForUser(owner.userId, {
          type: data.approvalStatus === "APPROVED" ? "LISTING_APPROVAL" : "SYSTEM",
          title: data.approvalStatus === "APPROVED" ? "محصول شما تایید شد" : "محصول شما رد شد",
          message:
            data.approvalStatus === "APPROVED"
              ? `ثبت «${owner.title ?? "محصول"}» توسط ادمین تأیید شد.`
              : `ثبت «${owner.title ?? "محصول"}» تایید نشد.${rejectReason ? `\nدلیل: ${rejectReason}` : ""}`,
          actionUrl: `/profile/products/${id}`,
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

  private buildFilters(query: AdminOwnerProductListQueryType) {
    const { search, approvalStatus, status, categoryId, cityId, userId } = query;

    return and(
      isNull(ownerProductRegistrations.deletedAt),
      approvalStatus ? eq(ownerProductRegistrations.approvalStatus, approvalStatus) : undefined,
      status ? eq(ownerProductRegistrations.status, status) : undefined,
      categoryId ? eq(ownerProductRegistrations.categoryId, categoryId) : undefined,
      cityId ? eq(ownerProductRegistrations.cityId, cityId) : undefined,
      userId ? eq(ownerProductRegistrations.userId, userId) : undefined,
      search
        ? or(like(ownerProductRegistrations.title, `%${search}%`), like(ownerProductRegistrations.description, `%${search}%`))
        : undefined,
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
