import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { users, wallets } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { toLatinDigits } from "@/common/utils/phone";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { DETAIL_COLUMNS, LIST_COLUMNS, SORT_MAP } from "@modules/admin/users/admin-user.constants";
import { normalizeBanExpiryDate } from "@modules/user/user-ban.utils";
import { walletServiceInstance } from "@modules/wallet/wallet.service";
import { businessServiceInstance } from "@modules/business/business.service";

import type {
  AdjustUserWalletBodyType,
  CreateUserBodyType,
  FindUsersQueryType,
  SetUserWalletCreditLimitBodyType,
  SetUserWalletLockBodyType,
  UpdateUserBodyType,
} from "@modules/admin/users/admin-user.dto";

type CreateData = Omit<CreateUserBodyType, "clearAvatar">;
type UpdateData = Omit<UpdateUserBodyType, "clearAvatar">;

export class AdminUserService {
  constructor(private readonly db: DBService) {}

  async find(query: FindUsersQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(LIST_COLUMNS)
        .from(users)
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(users).where(where),
    ]);

    return { data, pagination: AdminUtils.buildPagination(page, limit, total) };
  }

  async findOne(id: number): Promise<Record<string, unknown>> {
    const [row] = await this.db.instance
      .select({
        ...DETAIL_COLUMNS,
        walletId: wallets.id,
        walletBalance: wallets.balance,
        walletCreditLimit: wallets.creditLimit,
        walletBalanceHeld: wallets.balanceHeld,
        walletIsLocked: wallets.isLocked,
        walletLockReason: wallets.lockReason,
        walletLockedAt: wallets.lockedAt,
      })
      .from(users)
      .leftJoin(wallets, eq(users.id, wallets.userId))
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    if (row.walletId == null) {
      await walletServiceInstance.findOrCreate(id);
      return this.findOne(id);
    }

    const {
      walletId,
      walletBalance,
      walletCreditLimit,
      walletBalanceHeld,
      walletIsLocked,
      walletLockReason,
      walletLockedAt,
      ...user
    } = row;

    const balance = Number(walletBalance ?? 0);
    const creditLimit = Number(walletCreditLimit ?? 0);
    const balanceHeld = Number(walletBalanceHeld ?? 0);

    return {
      ...user,
      wallet: {
        id: walletId,
        balance,
        creditLimit,
        balanceHeld,
        availableToSpend: Math.max(0, balance + creditLimit),
        debt: balance < 0 ? Math.abs(balance) : 0,
        withdrawable: Math.max(0, balance),
        isLocked: Boolean(walletIsLocked),
        lockReason: walletLockReason ?? null,
        lockedAt: walletLockedAt ?? null,
      },
    };
  }

  async create(data: CreateData, avatar?: string) {
    try {
      const userId = await this.db.instance.transaction(async (tx) => {
        const [row] = await tx
          .insert(users)
          .values({
            phone: data.phone,
            firstName: data.firstName,
            lastName: data.lastName,
            email: data.email,
            username: data.username,
            role: data.role,
            status: data.status,
            isVerified: data.isVerified,
            isBanned: data.isBanned,
            banReason: data.banReason,
            banExpiry: normalizeBanExpiryDate(data.banExpiry),
            bannedAt: data.isBanned ? new Date() : null,
            responseStatus: data.responseStatus,
            smsNotificationsEnabled: data.smsNotificationsEnabled,
            ...(avatar ? { avatar } : {}),
          })
          .$returningId();

        await tx.insert(wallets).values({ userId: row.id });
        return row.id;
      });

      return this.findOne(userId);
    } catch (error) {
      this.throwWriteError(error);
    }
  }

  async update(id: number, data: UpdateData, avatar?: string) {
    await this.assertExists(id);

    const payload = patchPayload({
      phone: data.phone,
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      username: data.username,
      role: data.role,
      status: data.status,
      isVerified: data.isVerified,
      isBanned: data.isBanned,
      banReason: data.banReason,
      banExpiry: data.banExpiry !== undefined ? normalizeBanExpiryDate(data.banExpiry) : undefined,
      responseStatus: data.responseStatus,
      smsNotificationsEnabled: data.smsNotificationsEnabled,
      ...(avatar ? { avatar } : {}),
    }) as Record<string, unknown>;

    if (data.isBanned === true) {
      payload.bannedAt = new Date();
    } else if (data.isBanned === false) {
      payload.bannedAt = null;
      payload.banReason = null;
      payload.banExpiry = null;
    }

    if (Object.keys(payload).length === 0) return this.findOne(id);

    try {
      await this.db.instance.update(users).set(payload).where(eq(users.id, id));
      if (data.isBanned === true) {
        await businessServiceInstance.suspendByOwnerUserId(id);
      }
      return this.findOne(id);
    } catch (error) {
      this.throwWriteError(error);
    }
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance.update(users).set({ deletedAt: new Date(), status: "INACTIVE" }).where(eq(users.id, id));
    return { id, deleted: true };
  }

  async adjustWallet(userId: number, data: AdjustUserWalletBodyType) {
    await this.assertExists(userId);
    const result = await walletServiceInstance.adminAdjust(userId, data);
    const user = await this.findOne(userId);
    return { ...result, user };
  }

  async setWalletCreditLimit(userId: number, data: SetUserWalletCreditLimitBodyType) {
    await this.assertExists(userId);
    const wallet = await walletServiceInstance.setCreditLimit(
      userId,
      data.creditLimit,
      data.description,
    );
    const user = await this.findOne(userId);
    return { wallet, user };
  }

  async setWalletLock(userId: number, data: SetUserWalletLockBodyType) {
    await this.assertExists(userId);
    const wallet = await walletServiceInstance.setLocked(
      userId,
      data.locked,
      data.reason,
      data.description,
    );
    const user = await this.findOne(userId);
    return { wallet, user };
  }

  private buildFilters(query: FindUsersQueryType) {
    const { search, role, status, isVerified, isBanned } = query;
    const normalizedSearch = search ? this.normalizeUserSearch(search) : undefined;

    return and(
      isNull(users.deletedAt),
      role ? eq(users.role, role) : undefined,
      status ? eq(users.status, status) : undefined,
      isVerified != null ? eq(users.isVerified, isVerified) : undefined,
      isBanned != null ? eq(users.isBanned, isBanned) : undefined,
      normalizedSearch
        ? or(
            like(users.phone, `%${normalizedSearch}%`),
            like(users.firstName, `%${normalizedSearch}%`),
            like(users.lastName, `%${normalizedSearch}%`),
            like(users.username, `%${normalizedSearch}%`),
            like(users.email, `%${normalizedSearch}%`),
          )
        : undefined,
    );
  }

  private normalizeUserSearch(search: string) {
    const latin = toLatinDigits(search.trim());
    const digitsOnly = latin.replace(/\D/g, "");

    if (digitsOnly.length >= 3 && /^[\d\s+\-()]+$/.test(latin)) {
      return digitsOnly;
    }

    return latin;
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }

  private throwWriteError(error: unknown): never {
    if (error && typeof error === "object" && "code" in error && error.code === "ER_DUP_ENTRY") {
      throw createError(Errors.Conflict);
    }
    throw error;
  }
}

export const adminUserService = new AdminUserService(dbServiceInstance);
