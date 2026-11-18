import { and, asc, count, desc, eq, isNull, like, or, sql } from "drizzle-orm";

import {
  classifiedListings,
  listingReviews,
  ownerProductRegistrations,
  serviceProfiles,
  users,
} from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { persianLike } from "@/common/utils/persian-search.utils";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";

import type { AdminReviewListQueryType, AdminReviewUpdateBodyType } from "@modules/admin/reviews/admin-review.dto";

const SORT_MAP = {
  createdAt: listingReviews.createdAt,
  id: listingReviews.id,
  approvalStatus: listingReviews.approvalStatus,
  score: listingReviews.score,
} as const;

type ReviewListRow = {
  id: number;
  entityType: (typeof listingReviews.entityType.enumValues)[number] | string;
  entityId: number;
  userId: number;
  score: number | null;
  body: string;
  replyToId: number | null;
  approvalStatus: "APPROVED" | "PENDING" | "REJECTED";
  createdAt: Date | string;
  updatedAt: Date | string;
  authorPhone: string | null;
  authorFirstName: string | null;
  authorLastName: string | null;
  classifiedTitle: string | null;
  ownerProductTitle: string | null;
  serviceProfileName: string | null;
  serviceProfileSlug: string | null;
};

export class AdminReviewService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminReviewListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: listingReviews.id,
          entityType: listingReviews.entityType,
          entityId: listingReviews.entityId,
          userId: listingReviews.userId,
          score: listingReviews.score,
          body: listingReviews.body,
          replyToId: listingReviews.replyToId,
          approvalStatus: listingReviews.approvalStatus,
          createdAt: listingReviews.createdAt,
          updatedAt: listingReviews.updatedAt,
          authorPhone: users.phone,
          authorFirstName: users.firstName,
          authorLastName: users.lastName,
          classifiedTitle: classifiedListings.title,
          ownerProductTitle: ownerProductRegistrations.title,
          serviceProfileName: serviceProfiles.name,
          serviceProfileSlug: serviceProfiles.slug,
        })
        .from(listingReviews)
        .innerJoin(users, eq(users.id, listingReviews.userId))
        .leftJoin(
          classifiedListings,
          and(eq(listingReviews.entityType, "CLASSIFIED"), eq(classifiedListings.id, listingReviews.entityId)),
        )
        .leftJoin(
          ownerProductRegistrations,
          and(eq(listingReviews.entityType, "OWNER_PRODUCT"), eq(ownerProductRegistrations.id, listingReviews.entityId)),
        )
        .leftJoin(
          serviceProfiles,
          and(
            eq(listingReviews.entityType, "SERVICE_PROFILE"),
            eq(serviceProfiles.id, listingReviews.entityId),
          ),
        )
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(listingReviews).where(where),
    ]);

    return {
      data: data.map((row) => this.mapRow(row)),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select({
        id: listingReviews.id,
        entityType: listingReviews.entityType,
        entityId: listingReviews.entityId,
        userId: listingReviews.userId,
        score: listingReviews.score,
        body: listingReviews.body,
        replyToId: listingReviews.replyToId,
        approvalStatus: listingReviews.approvalStatus,
        createdAt: listingReviews.createdAt,
        updatedAt: listingReviews.updatedAt,
        authorPhone: users.phone,
        authorFirstName: users.firstName,
        authorLastName: users.lastName,
        classifiedTitle: classifiedListings.title,
        ownerProductTitle: ownerProductRegistrations.title,
        serviceProfileName: serviceProfiles.name,
        serviceProfileSlug: serviceProfiles.slug,
      })
      .from(listingReviews)
      .innerJoin(users, eq(users.id, listingReviews.userId))
      .leftJoin(
        classifiedListings,
        and(eq(listingReviews.entityType, "CLASSIFIED"), eq(classifiedListings.id, listingReviews.entityId)),
      )
      .leftJoin(
        ownerProductRegistrations,
        and(eq(listingReviews.entityType, "OWNER_PRODUCT"), eq(ownerProductRegistrations.id, listingReviews.entityId)),
      )
      .leftJoin(
        serviceProfiles,
        and(
          eq(listingReviews.entityType, "SERVICE_PROFILE"),
          eq(serviceProfiles.id, listingReviews.entityId),
        ),
      )
      .where(and(eq(listingReviews.id, id), isNull(listingReviews.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
    return this.mapRow(row);
  }

  async update(id: number, data: AdminReviewUpdateBodyType) {
    await this.assertExists(id);
    await this.db.instance
      .update(listingReviews)
      .set(patchPayload({ approvalStatus: data.approvalStatus }))
      .where(eq(listingReviews.id, id));
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance
      .update(listingReviews)
      .set({ deletedAt: sql`NOW(3)` })
      .where(eq(listingReviews.id, id));
    return { id, deleted: true };
  }

  private mapRow(row: ReviewListRow) {
    const entityTitle =
      row.entityType === "CLASSIFIED"
        ? row.classifiedTitle
        : row.entityType === "OWNER_PRODUCT"
          ? row.ownerProductTitle
          : row.entityType === "SERVICE_PROFILE"
            ? row.serviceProfileName
            : null;

    const publicHref =
      row.entityType === "CLASSIFIED"
        ? `/ads/${row.entityId}`
        : row.entityType === "OWNER_PRODUCT"
          ? `/products/${row.entityId}`
          : row.entityType === "SERVICE_PROFILE" && row.serviceProfileSlug
            ? `/service-providers/${encodeURIComponent(row.serviceProfileSlug)}`
            : null;

    return {
      id: row.id,
      entityType: row.entityType,
      entityId: row.entityId,
      entityTitle: entityTitle ?? null,
      userId: row.userId,
      score: row.score,
      body: row.body,
      replyToId: row.replyToId,
      approvalStatus: row.approvalStatus,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      authorPhone: row.authorPhone,
      authorName: [row.authorFirstName, row.authorLastName].filter(Boolean).join(" ") || null,
      publicHref,
    };
  }

  private buildFilters(query: AdminReviewListQueryType) {
    const { search, approvalStatus, entityType, entityId, userId } = query;

    return and(
      isNull(listingReviews.deletedAt),
      approvalStatus ? eq(listingReviews.approvalStatus, approvalStatus) : undefined,
      entityType ? eq(listingReviews.entityType, entityType) : undefined,
      entityId ? eq(listingReviews.entityId, entityId) : undefined,
      userId ? eq(listingReviews.userId, userId) : undefined,
      search ? persianLike(listingReviews.body, search) : undefined,
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: listingReviews.id })
      .from(listingReviews)
      .where(and(eq(listingReviews.id, id), isNull(listingReviews.deletedAt)))
      .limit(1);
    if (!row) throw createError(Errors.NotFound);
  }
}

export const adminReviewService = new AdminReviewService(dbServiceInstance);
