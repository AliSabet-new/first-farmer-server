import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { ownerProductRegistrations, users } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { DBService, dbServiceInstance } from "@/core";
import { LocationService, locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";

import { AdminUtils } from "@modules/admin/admin.utils";
import { OWNER_PRODUCT_ADMIN_LIST_SELECT } from "@modules/owner-product/owner-product.constants";
import { fetchOwnerProductMediaList } from "@modules/listing/listing-media.utils";

import type {
  AdminOwnerProductListQueryType,
  AdminOwnerProductUpdateBodyType,
} from "@modules/admin/owner-products/admin-owner-product.dto";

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

    const [media, labels] = await Promise.all([
      fetchOwnerProductMediaList(this.db.instance, id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
    ]);

    const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
    return { ...row, media, cityName: loc?.cityName ?? null, provinceName: loc?.provinceName ?? null };
  }

  async update(id: number, data: AdminOwnerProductUpdateBodyType) {
    await this.assertExists(id);

    const payload = patchPayload({
      title: data.title,
      description: data.description,
      approvalStatus: data.approvalStatus,
      status: data.status,
      publishedAt: data.publishedAt,
    });

    if (data.approvalStatus === "APPROVED") {
      payload.status = "ACTIVE";
      if (payload.publishedAt === undefined) payload.publishedAt = new Date();
    }

    if (data.approvalStatus === "REJECTED") {
      payload.status = "INACTIVE";
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(ownerProductRegistrations).set(payload).where(eq(ownerProductRegistrations.id, id));
    }

    if (data.approvalStatus === "APPROVED" || data.approvalStatus === "REJECTED") {
      const [owner] = await this.db.instance
        .select({ userId: ownerProductRegistrations.userId, title: ownerProductRegistrations.title })
        .from(ownerProductRegistrations)
        .where(eq(ownerProductRegistrations.id, id))
        .limit(1);

      if (owner) {
        void notificationServiceInstance.createForUser(owner.userId, {
          type: data.approvalStatus === "APPROVED" ? "LISTING_APPROVAL" : "SYSTEM",
          title: data.approvalStatus === "APPROVED" ? "محصول شما تایید شد" : "محصول شما رد شد",
          message:
            data.approvalStatus === "APPROVED"
              ? `ثبت «${owner.title ?? "محصول"}» منتشر شد.`
              : `ثبت «${owner.title ?? "محصول"}» تایید نشد.`,
          actionUrl: `/owner-products/${id}`,
        });
      }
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
        ? or(
            like(ownerProductRegistrations.title, `%${search}%`),
            like(ownerProductRegistrations.description, `%${search}%`),
          )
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
