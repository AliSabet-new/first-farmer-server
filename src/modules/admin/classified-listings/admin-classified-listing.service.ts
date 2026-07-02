import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { categories, classifiedListings, users } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { DBService, dbServiceInstance } from "@/core";
import { LocationService, locationServiceInstance } from "@modules/location";
import { notificationServiceInstance } from "@modules/notification/notification.service";

import { AdminUtils } from "@modules/admin/admin.utils";
import { CLASSIFIED_ADMIN_LIST_SELECT } from "@modules/classified-listing/classified-listing.constants";
import { fetchClassifiedMediaList } from "@modules/listing/listing-media.utils";

import type {
  AdminClassifiedListQueryType,
  AdminClassifiedUpdateBodyType,
} from "@modules/admin/classified-listings/admin-classified-listing.dto";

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

    const [media, labels] = await Promise.all([
      fetchClassifiedMediaList(this.db.instance, id),
      this.location.getLabelsByCityIds(this.db.instance, row.cityId != null ? [row.cityId] : []),
    ]);

    const loc = row.cityId != null ? labels.get(row.cityId) : undefined;
    return { ...row, media, cityName: loc?.cityName ?? null, provinceName: loc?.provinceName ?? null };
  }

  async update(id: number, data: AdminClassifiedUpdateBodyType) {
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
      await this.db.instance.update(classifiedListings).set(payload).where(eq(classifiedListings.id, id));
    }

    if (data.approvalStatus === "APPROVED" || data.approvalStatus === "REJECTED") {
      const [owner] = await this.db.instance
        .select({ userId: classifiedListings.userId, title: classifiedListings.title })
        .from(classifiedListings)
        .where(eq(classifiedListings.id, id))
        .limit(1);

      if (owner) {
        void notificationServiceInstance.createForUser(owner.userId, {
          type: data.approvalStatus === "APPROVED" ? "LISTING_APPROVAL" : "SYSTEM",
          title: data.approvalStatus === "APPROVED" ? "آگهی شما تایید شد" : "آگهی شما رد شد",
          message:
            data.approvalStatus === "APPROVED"
              ? `آگهی «${owner.title}» منتشر شد.`
              : `آگهی «${owner.title}» تایید نشد.`,
          actionUrl: `/classified-listings/${id}`,
        });
      }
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
