import { and, desc, eq, isNull } from "drizzle-orm";

import { businessProfiles, listingReviews, users } from "@/config";
import { ErrorDefinitions } from "@/common";
import { publicReviewPhoneTail } from "@/common/utils/phone";
import { AppError, DBService, dbServiceInstance } from "@/core";

import type { CreateBusinessReviewSchemaType } from "@modules/business/business-review.dto";

const ENTITY_TYPE = "BUSINESS" as const;

type BusinessRow = typeof businessProfiles.$inferSelect;

export class BusinessReviewService {
  constructor(private readonly db: DBService) {}

  async listPublicByBusinessId(businessId: number) {
    const business = await this.requireActiveBusiness(businessId);

    const rows = await this.db.instance
      .select({
        id: listingReviews.id,
        score: listingReviews.score,
        body: listingReviews.body,
        replyToId: listingReviews.replyToId,
        createdAt: listingReviews.createdAt,
        userId: users.id,
        phone: users.phone,
      })
      .from(listingReviews)
      .innerJoin(users, eq(users.id, listingReviews.userId))
      .where(
        and(
          eq(listingReviews.entityType, ENTITY_TYPE),
          eq(listingReviews.entityId, business.id),
          eq(listingReviews.approvalStatus, "APPROVED"),
          isNull(listingReviews.deletedAt),
          isNull(users.deletedAt),
        ),
      )
      .orderBy(desc(listingReviews.createdAt));

    const reviews = rows.map((row) => ({
      id: row.id,
      score: row.score,
      body: row.body,
      replyToId: row.replyToId,
      createdAt: row.createdAt,
      user: {
        id: row.userId,
        firstName: null as string | null,
        lastName: null as string | null,
        phone: publicReviewPhoneTail(row.phone),
      },
    }));

    const scored = reviews.filter((r) => r.score != null && r.score > 0);
    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<number, number>;
    for (const review of scored) {
      const star = review.score as number;
      if (star >= 1 && star <= 5) distribution[star] += 1;
    }

    const averageScore =
      scored.length > 0
        ? Math.round(
            (scored.reduce((sum, r) => sum + (r.score ?? 0), 0) / scored.length) * 10,
          ) / 10
        : null;

    return {
      reviews,
      summary: {
        total: reviews.filter((r) => r.replyToId == null).length,
        averageScore,
        distribution,
      },
    };
  }

  async createByBusinessId(
    userId: number,
    businessId: number,
    data: CreateBusinessReviewSchemaType,
  ) {
    const business = await this.requireActiveBusiness(businessId);

    if (business.ownerUserId === userId) {
      throw new AppError("نمی‌توانید برای فروشگاه خودتان نظر ثبت کنید.", 400);
    }

    if (data.replyToId) {
      const [parent] = await this.db.instance
        .select({ id: listingReviews.id })
        .from(listingReviews)
        .where(
          and(
            eq(listingReviews.id, data.replyToId),
            eq(listingReviews.entityType, ENTITY_TYPE),
            eq(listingReviews.entityId, business.id),
            eq(listingReviews.approvalStatus, "APPROVED"),
            isNull(listingReviews.deletedAt),
          ),
        )
        .limit(1);
      if (!parent) throw new AppError("نظر والد یافت نشد.", 404);
    }

    const reviewBody =
      data.body?.trim() || (data.score ? "امتیاز بدون توضیحات" : "");

    const [inserted] = await this.db.instance
      .insert(listingReviews)
      .values({
        entityType: ENTITY_TYPE,
        entityId: business.id,
        userId,
        score: data.score ?? null,
        body: reviewBody,
        replyToId: data.replyToId ?? null,
        approvalStatus: "PENDING",
      })
      .$returningId();

    const [row] = await this.db.instance
      .select({
        id: listingReviews.id,
        score: listingReviews.score,
        body: listingReviews.body,
        replyToId: listingReviews.replyToId,
        approvalStatus: listingReviews.approvalStatus,
        createdAt: listingReviews.createdAt,
        userId: users.id,
        phone: users.phone,
      })
      .from(listingReviews)
      .innerJoin(users, eq(users.id, listingReviews.userId))
      .where(eq(listingReviews.id, inserted.id))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);

    return {
      id: row.id,
      score: row.score,
      body: row.body,
      replyToId: row.replyToId,
      approvalStatus: row.approvalStatus,
      createdAt: row.createdAt,
      user: {
        id: row.userId,
        firstName: null as string | null,
        lastName: null as string | null,
        phone: publicReviewPhoneTail(row.phone),
      },
    };
  }

  private async requireActiveBusiness(businessId: number): Promise<BusinessRow> {
    if (!Number.isFinite(businessId) || businessId <= 0) {
      throw new AppError(...ErrorDefinitions.Resource.NotFound);
    }

    const [row] = await this.db.instance
      .select()
      .from(businessProfiles)
      .where(
        and(
          eq(businessProfiles.id, businessId),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }
}

export const businessReviewServiceInstance = new BusinessReviewService(dbServiceInstance);
