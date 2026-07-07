import { and, count, eq, isNull } from "drizzle-orm";

import {
  classifiedListings,
  ownerProductRegistrations,
  userSavedItems,
  users,
  vendors,
  wallets,
} from "@/config";
import { ErrorDefinitions, type AnyErrorDefinition } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { walletServiceInstance } from "@modules/wallet/wallet.service";
import { buildSavedItemLiveWhere } from "@modules/saved-item/saved-item-entity.utils";

import type { UserProfileQuerySchemaType, UserUpdateSchemaType } from "@modules/user/user.dto";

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

  async profile(userId: number, type: UserProfileQuerySchemaType["type"] = "full") {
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
        return basicUser;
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

      const stats = await this.countUserListings(userId);
      const { walletId, walletBalance, vendorId, vendorName, vendorSlug, ...user } = row;

      return {
        ...user,
        wallet: { id: walletId, balance: walletBalance },
        vendor: vendorId != null ? { id: vendorId, name: vendorName, slug: vendorSlug } : null,
        stats,
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }

  async update({ userId, data }: { userId: number; data: UserUpdateSchemaType & { avatar?: string } }) {
    try {
      const payload = {
        ...data,
        email: data.email === "" ? null : data.email,
      };

      await this.db.instance.update(users).set(payload).where(eq(users.id, userId));
      return { userId };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }
}

export const userServiceInstance = new UserService(dbServiceInstance);
