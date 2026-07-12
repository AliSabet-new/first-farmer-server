import { and, count, desc, eq, inArray, isNull } from "drizzle-orm";

import { follows, users } from "@/config";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { ErrorDefinitions } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";

import {
  FOLLOW_ACTIVE_STATUS,
  FOLLOW_PEER_SELECT,
  FOLLOW_ROW_SELECT,
  followPeer,
} from "@modules/follow/follow.constants";
import type {
  FollowCheckQuerySchemaType,
  FollowListQuerySchemaType,
  FollowUserBodySchemaType,
} from "@modules/follow/follow.dto";

export class FollowService {
  constructor(private readonly db: DBService) {}

  private assertNotSelf(followerId: number, followingId: number) {
    if (followerId === followingId) {
      throw new AppError("نمی‌توانید خودتان را دنبال کنید.", 400);
    }
  }

  private async assertActiveUser(userId: number) {
    const [row] = await this.db.instance
      .select({ id: users.id, status: users.status })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    if (row.status !== "ACTIVE") {
      throw new AppError("این کاربر در دسترس نیست.", 400);
    }
  }

  async follow(followerId: number, data: FollowUserBodySchemaType) {
    this.assertNotSelf(followerId, data.followingId);
    await this.assertActiveUser(data.followingId);

    const [existing] = await this.db.instance
      .select(FOLLOW_ROW_SELECT)
      .from(follows)
      .where(
        and(eq(follows.followerId, followerId), eq(follows.followingId, data.followingId)),
      )
      .limit(1);

    if (existing) {
      if (existing.status === FOLLOW_ACTIVE_STATUS) {
        return { following: true as const, status: existing.status, item: existing };
      }

      await this.db.instance
        .update(follows)
        .set({ status: FOLLOW_ACTIVE_STATUS })
        .where(eq(follows.id, existing.id));

      const [updated] = await this.db.instance
        .select(FOLLOW_ROW_SELECT)
        .from(follows)
        .where(eq(follows.id, existing.id))
        .limit(1);

      if (!updated) throw new AppError(...ErrorDefinitions.Http.Internal);
      return { following: true as const, status: updated.status, item: updated };
    }

    const [inserted] = await this.db.instance
      .insert(follows)
      .values({
        followerId,
        followingId: data.followingId,
        status: FOLLOW_ACTIVE_STATUS,
      })
      .$returningId();

    const [row] = await this.db.instance
      .select(FOLLOW_ROW_SELECT)
      .from(follows)
      .where(eq(follows.id, inserted.id))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);
    return { following: true as const, status: row.status, item: row };
  }

  async unfollow(followerId: number, data: FollowUserBodySchemaType) {
    this.assertNotSelf(followerId, data.followingId);

    await this.db.instance
      .update(follows)
      .set({ status: "UNFOLLOWED" })
      .where(
        and(
          eq(follows.followerId, followerId),
          eq(follows.followingId, data.followingId),
          eq(follows.status, FOLLOW_ACTIVE_STATUS),
        ),
      );

    return { following: false as const, status: "UNFOLLOWED" as const };
  }

  async check(followerId: number, query: FollowCheckQuerySchemaType) {
    const { userIds } = query;

    const rows = await this.db.instance
      .select({ followingId: follows.followingId, status: follows.status })
      .from(follows)
      .where(
        and(
          eq(follows.followerId, followerId),
          eq(follows.status, FOLLOW_ACTIVE_STATUS),
          inArray(follows.followingId, userIds),
        ),
      );

    const followingSet = new Set(rows.map((row) => row.followingId));

    return {
      followingUserIds: userIds.filter((id) => followingSet.has(id)),
      followingByUserId: Object.fromEntries(userIds.map((id) => [String(id), followingSet.has(id)])),
    };
  }

  async listFollowing(viewerId: number, query: FollowListQuerySchemaType) {
    const targetUserId = query.userId ?? viewerId;
    const { page, limit } = query;
    const offset = page * limit;

    const where = and(
      eq(follows.followerId, targetUserId),
      eq(follows.status, FOLLOW_ACTIVE_STATUS),
      isNull(followPeer.deletedAt),
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: follows.id,
          status: follows.status,
          createdAt: follows.createdAt,
          updatedAt: follows.updatedAt,
          userId: FOLLOW_PEER_SELECT.id,
          userFirstName: FOLLOW_PEER_SELECT.firstName,
          userLastName: FOLLOW_PEER_SELECT.lastName,
          userAvatar: FOLLOW_PEER_SELECT.avatar,
          userIsVerified: FOLLOW_PEER_SELECT.isVerified,
          userResponseStatus: FOLLOW_PEER_SELECT.responseStatus,
        })
        .from(follows)
        .innerJoin(followPeer, eq(follows.followingId, followPeer.id))
        .where(where)
        .orderBy(desc(follows.updatedAt))
        .limit(limit)
        .offset(offset),
      this.db.instance
        .select({ total: count() })
        .from(follows)
        .innerJoin(followPeer, eq(follows.followingId, followPeer.id))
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

  async listFollowers(viewerId: number, query: FollowListQuerySchemaType) {
    const targetUserId = query.userId ?? viewerId;
    const { page, limit } = query;
    const offset = page * limit;

    const where = and(
      eq(follows.followingId, targetUserId),
      eq(follows.status, FOLLOW_ACTIVE_STATUS),
      isNull(followPeer.deletedAt),
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          id: follows.id,
          status: follows.status,
          createdAt: follows.createdAt,
          updatedAt: follows.updatedAt,
          userId: FOLLOW_PEER_SELECT.id,
          userFirstName: FOLLOW_PEER_SELECT.firstName,
          userLastName: FOLLOW_PEER_SELECT.lastName,
          userAvatar: FOLLOW_PEER_SELECT.avatar,
          userIsVerified: FOLLOW_PEER_SELECT.isVerified,
          userResponseStatus: FOLLOW_PEER_SELECT.responseStatus,
        })
        .from(follows)
        .innerJoin(followPeer, eq(follows.followerId, followPeer.id))
        .where(where)
        .orderBy(desc(follows.updatedAt))
        .limit(limit)
        .offset(offset),
      this.db.instance
        .select({ total: count() })
        .from(follows)
        .innerJoin(followPeer, eq(follows.followerId, followPeer.id))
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

  async countsForUser(userId: number) {
    const [[followersRow], [followingRow]] = await Promise.all([
      this.db.instance
        .select({ total: count() })
        .from(follows)
        .where(and(eq(follows.followingId, userId), eq(follows.status, FOLLOW_ACTIVE_STATUS))),
      this.db.instance
        .select({ total: count() })
        .from(follows)
        .where(and(eq(follows.followerId, userId), eq(follows.status, FOLLOW_ACTIVE_STATUS))),
    ]);

    return {
      followersCount: Number(followersRow?.total ?? 0),
      followingCount: Number(followingRow?.total ?? 0),
    };
  }

  async isFollowing(followerId: number, followingId: number) {
    const [row] = await this.db.instance
      .select({ id: follows.id })
      .from(follows)
      .where(
        and(
          eq(follows.followerId, followerId),
          eq(follows.followingId, followingId),
          eq(follows.status, FOLLOW_ACTIVE_STATUS),
        ),
      )
      .limit(1);

    return Boolean(row);
  }
}

export const followServiceInstance = new FollowService(dbServiceInstance);
