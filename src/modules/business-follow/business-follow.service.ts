import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";

import { businessFollows, businessProfiles, cities, provinces, users } from "@/config";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { ErrorDefinitions } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { buildBusinessMedia } from "@modules/business/business-media.utils";

import {
  BUSINESS_FOLLOW_ACTIVE_STATUS,
  BUSINESS_FOLLOW_BUSINESS_SELECT,
  BUSINESS_FOLLOW_PEER_SELECT,
  BUSINESS_FOLLOW_ROW_SELECT,
  businessFollowPeer,
} from "@modules/business-follow/business-follow.constants";
import type {
  BusinessFollowBodySchemaType,
  BusinessFollowCheckQuerySchemaType,
  BusinessFollowFollowersListQuerySchemaType,
  BusinessFollowFollowingListQuerySchemaType,
} from "@modules/business-follow/business-follow.dto";

export class BusinessFollowService {
  constructor(private readonly db: DBService) {}

  private async assertActiveBusiness(businessId: number) {
    const [row] = await this.db.instance
      .select({
        id: businessProfiles.id,
        ownerUserId: businessProfiles.ownerUserId,
        status: businessProfiles.status,
      })
      .from(businessProfiles)
      .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (row.status !== "ACTIVE") {
      throw new AppError("این فروشگاه در دسترس نیست.", 400);
    }
    return row;
  }

  async follow(followerId: number, data: BusinessFollowBodySchemaType) {
    const business = await this.assertActiveBusiness(data.businessId);
    if (business.ownerUserId === followerId) {
      throw new AppError("نمی‌توانید فروشگاه خودتان را دنبال کنید.", 400);
    }

    const [existing] = await this.db.instance
      .select(BUSINESS_FOLLOW_ROW_SELECT)
      .from(businessFollows)
      .where(and(eq(businessFollows.followerId, followerId), eq(businessFollows.businessId, data.businessId)))
      .limit(1);

    if (existing) {
      if (existing.status === BUSINESS_FOLLOW_ACTIVE_STATUS) {
        return { following: true as const, status: existing.status, item: existing };
      }

      await this.db.instance
        .update(businessFollows)
        .set({ status: BUSINESS_FOLLOW_ACTIVE_STATUS })
        .where(eq(businessFollows.id, existing.id));

      const [updated] = await this.db.instance
        .select(BUSINESS_FOLLOW_ROW_SELECT)
        .from(businessFollows)
        .where(eq(businessFollows.id, existing.id))
        .limit(1);

      if (!updated) throw new AppError(...ErrorDefinitions.Http.Internal);
      return { following: true as const, status: updated.status, item: updated };
    }

    const [inserted] = await this.db.instance
      .insert(businessFollows)
      .values({
        followerId,
        businessId: data.businessId,
        status: BUSINESS_FOLLOW_ACTIVE_STATUS,
      })
      .$returningId();

    const [row] = await this.db.instance
      .select(BUSINESS_FOLLOW_ROW_SELECT)
      .from(businessFollows)
      .where(eq(businessFollows.id, inserted.id))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);
    return { following: true as const, status: row.status, item: row };
  }

  async unfollow(followerId: number, data: BusinessFollowBodySchemaType) {
    await this.db.instance
      .update(businessFollows)
      .set({ status: "UNFOLLOWED" })
      .where(
        and(
          eq(businessFollows.followerId, followerId),
          eq(businessFollows.businessId, data.businessId),
          eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS),
        ),
      );

    return { following: false as const, status: "UNFOLLOWED" as const };
  }

  async check(followerId: number, query: BusinessFollowCheckQuerySchemaType) {
    const { businessIds } = query;

    const rows = await this.db.instance
      .select({ businessId: businessFollows.businessId })
      .from(businessFollows)
      .where(
        and(
          eq(businessFollows.followerId, followerId),
          eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS),
          inArray(businessFollows.businessId, businessIds),
        ),
      );

    const followingSet = new Set(rows.map((row) => row.businessId));

    return {
      followingBusinessIds: businessIds.filter((id) => followingSet.has(id)),
      followingByBusinessId: Object.fromEntries(businessIds.map((id) => [String(id), followingSet.has(id)])),
    };
  }

  async listFollowing(viewerId: number, query: BusinessFollowFollowingListQuerySchemaType) {
    const targetUserId = query.userId ?? viewerId;
    const { page, limit } = query;
    const offset = page * limit;

    const where = and(
      eq(businessFollows.followerId, targetUserId),
      eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS),
      eq(businessProfiles.status, "ACTIVE"),
      isNull(businessProfiles.deletedAt),
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: businessFollows.id,
          status: businessFollows.status,
          createdAt: businessFollows.createdAt,
          updatedAt: businessFollows.updatedAt,
          businessId: BUSINESS_FOLLOW_BUSINESS_SELECT.id,
          businessName: BUSINESS_FOLLOW_BUSINESS_SELECT.name,
          businessSlug: BUSINESS_FOLLOW_BUSINESS_SELECT.slug,
          businessKind: BUSINESS_FOLLOW_BUSINESS_SELECT.kind,
          businessLogoPath: BUSINESS_FOLLOW_BUSINESS_SELECT.logoPath,
          businessCoverPath: BUSINESS_FOLLOW_BUSINESS_SELECT.coverPath,
          businessTrustLevel: BUSINESS_FOLLOW_BUSINESS_SELECT.trustLevel,
          businessOwnerUserId: BUSINESS_FOLLOW_BUSINESS_SELECT.ownerUserId,
          cityName: cities.name,
          provinceName: provinces.name,
          ownerAvatar: users.avatar,
        })
        .from(businessFollows)
        .innerJoin(businessProfiles, eq(businessFollows.businessId, businessProfiles.id))
        .innerJoin(users, eq(businessProfiles.ownerUserId, users.id))
        .leftJoin(cities, eq(businessProfiles.cityId, cities.id))
        .leftJoin(provinces, eq(businessProfiles.provinceId, provinces.id))
        .where(where)
        .orderBy(desc(businessFollows.updatedAt))
        .limit(limit)
        .offset(offset),
      this.db.instance
        .select({ total: count() })
        .from(businessFollows)
        .innerJoin(businessProfiles, eq(businessFollows.businessId, businessProfiles.id))
        .where(where),
    ]);

    return {
      data: rows.map((row) => {
        const media = buildBusinessMedia({
          logoPath: row.businessLogoPath,
          coverPath: row.businessCoverPath,
          galleryPaths: null,
          ownerAvatar: row.ownerAvatar,
          video: null,
        });
        return {
          id: row.id,
          status: row.status,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          business: {
            id: row.businessId,
            name: row.businessName,
            slug: row.businessSlug,
            kind: row.businessKind ?? "SUPPLIER",
            trustLevel: row.businessTrustLevel ?? 1,
            ownerUserId: row.businessOwnerUserId,
            cityName: row.cityName,
            provinceName: row.provinceName,
            media,
            logoPath: media.displayLogoUrl,
          },
        };
      }),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async listFollowers(_viewerId: number, query: BusinessFollowFollowersListQuerySchemaType) {
    await this.assertActiveBusiness(query.businessId);

    const { page, limit, businessId } = query;
    const offset = page * limit;

    const where = and(
      eq(businessFollows.businessId, businessId),
      eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS),
      isNull(businessFollowPeer.deletedAt),
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: businessFollows.id,
          status: businessFollows.status,
          createdAt: businessFollows.createdAt,
          updatedAt: businessFollows.updatedAt,
          userId: BUSINESS_FOLLOW_PEER_SELECT.id,
          userFirstName: BUSINESS_FOLLOW_PEER_SELECT.firstName,
          userLastName: BUSINESS_FOLLOW_PEER_SELECT.lastName,
          userAvatar: BUSINESS_FOLLOW_PEER_SELECT.avatar,
          userIsVerified: BUSINESS_FOLLOW_PEER_SELECT.isVerified,
          userResponseStatus: BUSINESS_FOLLOW_PEER_SELECT.responseStatus,
        })
        .from(businessFollows)
        .innerJoin(businessFollowPeer, eq(businessFollows.followerId, businessFollowPeer.id))
        .where(where)
        .orderBy(desc(businessFollows.updatedAt))
        .limit(limit)
        .offset(offset),
      this.db.instance
        .select({ total: count() })
        .from(businessFollows)
        .innerJoin(businessFollowPeer, eq(businessFollows.followerId, businessFollowPeer.id))
        .where(where),
    ]);

    return {
      data: rows.map((row) => ({
        id: row.id,
        status: row.status,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        user: {
          id: row.userId,
          firstName: row.userFirstName,
          lastName: row.userLastName,
          avatar: row.userAvatar,
          isVerified: row.userIsVerified,
          responseStatus: row.userResponseStatus,
        },
      })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  async followersCount(businessId: number) {
    const [row] = await this.db.instance
      .select({ total: count() })
      .from(businessFollows)
      .where(and(eq(businessFollows.businessId, businessId), eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS)));

    return Number(row?.total ?? 0);
  }

  async followersCountsByBusinessIds(businessIds: number[]) {
    const map = new Map<number, number>();
    if (businessIds.length === 0) return map;

    const rows = await this.db.instance
      .select({
        businessId: businessFollows.businessId,
        total: count(),
      })
      .from(businessFollows)
      .where(and(inArray(businessFollows.businessId, businessIds), eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS)))
      .groupBy(businessFollows.businessId);

    for (const row of rows) {
      map.set(row.businessId, Number(row.total));
    }
    return map;
  }

  async followingBusinessesCount(userId: number) {
    const [row] = await this.db.instance
      .select({ total: count() })
      .from(businessFollows)
      .innerJoin(businessProfiles, eq(businessFollows.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessFollows.followerId, userId),
          eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS),
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
        ),
      );

    return Number(row?.total ?? 0);
  }

  async isFollowing(followerId: number, businessId: number) {
    const [row] = await this.db.instance
      .select({ id: businessFollows.id })
      .from(businessFollows)
      .where(
        and(
          eq(businessFollows.followerId, followerId),
          eq(businessFollows.businessId, businessId),
          eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS),
        ),
      )
      .limit(1);

    return Boolean(row);
  }

  async followingSetForViewer(viewerId: number, businessIds: number[]) {
    const set = new Set<number>();
    if (businessIds.length === 0) return set;

    const rows = await this.db.instance
      .select({ businessId: businessFollows.businessId })
      .from(businessFollows)
      .where(
        and(
          eq(businessFollows.followerId, viewerId),
          eq(businessFollows.status, BUSINESS_FOLLOW_ACTIVE_STATUS),
          inArray(businessFollows.businessId, businessIds),
        ),
      );

    for (const row of rows) set.add(row.businessId);
    return set;
  }
}

export const businessFollowServiceInstance = new BusinessFollowService(dbServiceInstance);
