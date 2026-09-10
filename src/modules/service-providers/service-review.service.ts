import { and, desc, eq, isNull } from "drizzle-orm";

import { listingReviews, serviceProfiles, users } from "@/config";
import { ErrorDefinitions } from "@/common";
import { publicReviewPhoneTail } from "@/common/utils/phone";
import { AppError, DBService, dbServiceInstance } from "@/core";

import type { CreateServiceProfileReviewSchemaType } from "@modules/service-providers/service-review.dto";

const ENTITY_TYPE = "SERVICE_PROFILE" as const;

type ProfileRow = typeof serviceProfiles.$inferSelect;

export class ServiceReviewService {
  constructor(private readonly db: DBService) {}

  async listPublicBySlug(slug: string) {
    const profile = await this.requireActiveBySlug(slug);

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
          eq(listingReviews.entityId, profile.id),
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

  /**
   * Phase 1: open comments for any signed-in user (except the profile owner).
   * Later: require completed service_request for the requester.
   */
  async createBySlug(
    userId: number,
    slug: string,
    data: CreateServiceProfileReviewSchemaType,
  ) {
    const profile = await this.requireActiveBySlug(slug);

    if (profile.ownerUserId === userId) {
      throw new AppError("نمی‌توانید برای پروفایل خودتان نظر ثبت کنید.", 400);
    }

    if (data.replyToId) {
      const [parent] = await this.db.instance
        .select({ id: listingReviews.id })
        .from(listingReviews)
        .where(
          and(
            eq(listingReviews.id, data.replyToId),
            eq(listingReviews.entityType, ENTITY_TYPE),
            eq(listingReviews.entityId, profile.id),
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
        entityId: profile.id,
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

  private async requireActiveBySlug(slug: string): Promise<ProfileRow> {
    const trimmed = slug.trim();
    if (!trimmed) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    const [row] = await this.db.instance
      .select()
      .from(serviceProfiles)
      .where(
        and(
          eq(serviceProfiles.slug, trimmed),
          eq(serviceProfiles.status, "ACTIVE"),
          isNull(serviceProfiles.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }
}

export const serviceReviewServiceInstance = new ServiceReviewService(dbServiceInstance);
