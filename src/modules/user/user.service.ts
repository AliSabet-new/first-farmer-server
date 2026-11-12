import { and, count, eq, isNull } from "drizzle-orm";

import { classifiedListings, ownerProductRegistrations, userSavedItems, users, vendors, wallets } from "@/config";
import { ErrorDefinitions, patchPayload, type AnyErrorDefinition } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { walletServiceInstance } from "@modules/wallet/wallet.service";
import { buildSavedItemLiveWhere } from "@modules/saved-item/saved-item-entity.utils";

import type { UserProfileQuerySchemaType, UserUpdateSchemaType } from "@modules/user/user.dto";
import { followServiceInstance } from "@modules/follow/follow.service";
import { adminStaffPermissionService } from "@modules/admin/staff-permissions";
import { isAdminPanelRole } from "@modules/admin/admin-permissions";

export class UserService {
  constructor(private readonly db: DBService) {}

  private checkExist<T, U extends AnyErrorDefinition>(
    model: T | null | undefined,
    error: U = ErrorDefinitions.Resource.NotFound as U,
  ): asserts model is T {
    if (model == null) {
      throw new AppError(error[0], error[1]);
    }
  }

  private async countUserListings(userId: number) {
    const [[productsRow], [adsRow], [savedRow]] = await Promise.all([
      this.db.instance
        .select({ total: count() })
        .from(ownerProductRegistrations)
        .where(and(eq(ownerProductRegistrations.userId, userId), isNull(ownerProductRegistrations.deletedAt))),
      this.db.instance
        .select({ total: count() })
        .from(classifiedListings)
        .where(and(eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt))),
      this.db.instance
        .select({ total: count() })
        .from(userSavedItems)
        .where(and(eq(userSavedItems.userId, userId), await buildSavedItemLiveWhere(this.db.instance))),
    ]);

    return {
      productsCount: Number(productsRow?.total ?? 0),
      adsCount: Number(adsRow?.total ?? 0),
      savedCount: Number(savedRow?.total ?? 0),
    };
  }

  async countActivePublic() {
    const [{ total }] = await this.db.instance
      .select({ total: count() })
      .from(users)
      .where(and(eq(users.status, "ACTIVE"), eq(users.isBanned, false), isNull(users.deletedAt)));

    return Number(total ?? 0);
  }

  async profile(userId: number, type: UserProfileQuerySchemaType["type"] = "full"): Promise<any> {
    try {
      if (type !== "full") {
        const [basicUser] = await this.db.instance
          .select({
            id: users.id,
            phone: users.phone,
            role: users.role,
            avatar: users.avatar,
            firstName: users.firstName,
            lastName: users.lastName,
          })
          .from(users)
          .where(and(eq(users.id, userId), isNull(users.deletedAt)));
        this.checkExist(basicUser, ErrorDefinitions.Resource.NotFound);
        const permissions = isAdminPanelRole(basicUser.role)
          ? [...(await adminStaffPermissionService.resolveForUser(userId, basicUser.role))]
          : [];
        return { ...basicUser, permissions };
      }

      const [row] = await this.db.instance
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
          email: users.email,
          username: users.username,
          avatar: users.avatar,
          role: users.role,
          status: users.status,
          isVerified: users.isVerified,
          responseStatus: users.responseStatus,
          smsNotificationsEnabled: users.smsNotificationsEnabled,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
          walletId: wallets.id,
          walletBalance: wallets.balance,
          walletBonusBalance: wallets.bonusBalance,
          walletCreditLimit: wallets.creditLimit,
          walletBalanceHeld: wallets.balanceHeld,
          walletIsLocked: wallets.isLocked,
          walletLockReason: wallets.lockReason,
          vendorId: vendors.id,
          vendorName: vendors.name,
          vendorSlug: vendors.slug,
        })
        .from(users)
        .leftJoin(wallets, eq(users.id, wallets.userId))
        .leftJoin(vendors, eq(users.id, vendors.userId))
        .where(and(eq(users.id, userId), isNull(users.deletedAt)));

      this.checkExist(row, ErrorDefinitions.Resource.NotFound);

      if (row.walletId == null) {
        await walletServiceInstance.findOrCreate(userId);
        return this.profile(userId, type);
      }

      const [stats, followCounts] = await Promise.all([
        this.countUserListings(userId),
        followServiceInstance.countsForUser(userId),
      ]);
      const {
        walletId,
        walletBalance,
        walletBonusBalance,
        walletCreditLimit,
        walletBalanceHeld,
        walletIsLocked,
        walletLockReason,
        vendorId,
        vendorName,
        vendorSlug,
        ...user
      } = row;

      const balance = Number(walletBalance ?? 0);
      const bonusBalance = Number(walletBonusBalance ?? 0);
      const creditLimit = Number(walletCreditLimit ?? 0);
      const balanceHeld = Number(walletBalanceHeld ?? 0);

      const permissions = isAdminPanelRole(user.role)
        ? [...(await adminStaffPermissionService.resolveForUser(userId, user.role))]
        : [];

      return {
        ...user,
        permissions,
        wallet: {
          id: walletId,
          balance,
          bonusBalance,
          creditLimit,
          balanceHeld,
          availableToSpend: Math.max(0, balance + creditLimit),
          availableForPromo: Math.max(0, bonusBalance + balance + creditLimit),
          debt: balance < 0 ? Math.abs(balance) : 0,
          withdrawable: Math.max(0, balance),
          isLocked: Boolean(walletIsLocked),
          lockReason: walletLockReason ?? null,
        },
        vendor: vendorId != null ? { id: vendorId, name: vendorName, slug: vendorSlug } : null,
        stats: {
          ...stats,
          ...followCounts,
        },
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }

  async publicProfile(userId: number, viewerId: number | null) {
    const [row] = await this.db.instance
      .select({
        id: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        avatar: users.avatar,
        username: users.username,
        isVerified: users.isVerified,
        responseStatus: users.responseStatus,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt), eq(users.status, "ACTIVE")))
      .limit(1);

    this.checkExist(row, ErrorDefinitions.Resource.NotFound);

    const [listingStats, followCounts] = await Promise.all([
      this.countUserListings(userId),
      followServiceInstance.countsForUser(userId),
    ]);

    const isOwnProfile = viewerId != null && viewerId === userId;
    const isFollowing = viewerId != null && !isOwnProfile ? await followServiceInstance.isFollowing(viewerId, userId) : false;

    return {
      ...row,
      stats: {
        productsCount: listingStats.productsCount,
        adsCount: listingStats.adsCount,
        ...followCounts,
      },
      isOwnProfile,
      isFollowing,
    };
  }

  async update({ userId, data }: { userId: number; data: UserUpdateSchemaType & { avatar?: string } }) {
    try {
      const payload = patchPayload({
        ...data,
        email: data.email === "" ? null : data.email,
      });

      if (Object.keys(payload).length === 0) {
        return { userId };
      }

      await this.db.instance.update(users).set(payload).where(eq(users.id, userId));
      return { userId };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }
}

export const userServiceInstance = new UserService(dbServiceInstance);
