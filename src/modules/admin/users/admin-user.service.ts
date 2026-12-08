import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { auditLogs, users, wallets } from "@/config";
import {
  createError,
  Errors,
  generateRandomCode,
  OTP_EXPIRY_MS,
  patchPayload,
} from "@/common";
import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { toLatinDigits } from "@/common/utils/phone";
import { AppError, DBService, dbServiceInstance, JwtUtil, jwtUtilInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { adminStaffPermissionService } from "@modules/admin/staff-permissions";
import { DETAIL_COLUMNS, LIST_COLUMNS, PRIVILEGED_ROLES, SORT_MAP } from "@modules/admin/users/admin-user.constants";
import { assertUserCanAccess } from "@modules/user/user-access.utils";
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
  constructor(
    private readonly db: DBService,
    private readonly jwtUtil: JwtUtil = jwtUtilInstance,
  ) {}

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
        walletBonusBalance: wallets.bonusBalance,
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
      walletBonusBalance,
      walletCreditLimit,
      walletBalanceHeld,
      walletIsLocked,
      walletLockReason,
      walletLockedAt,
      ...user
    } = row;

    const balance = Number(walletBalance ?? 0);
    const bonusBalance = Number(walletBonusBalance ?? 0);
    const creditLimit = Number(walletCreditLimit ?? 0);
    const balanceHeld = Number(walletBalanceHeld ?? 0);

    const permissions =
      user.role === "STAFF" ? await adminStaffPermissionService.listGrantsForUser(id) : [];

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
        lockedAt: walletLockedAt ?? null,
      },
    };
  }

  async create(data: CreateData, avatar: string | undefined, actorUserId: number) {
    try {
      const { permissionIds, ...userData } = data;
      const userId = await this.db.instance.transaction(async (tx) => {
        const [row] = await tx
          .insert(users)
          .values({
            phone: userData.phone,
            firstName: userData.firstName,
            lastName: userData.lastName,
            email: userData.email,
            username: userData.username,
            role: userData.role,
            status: userData.status,
            isVerified: userData.isVerified,
            isBanned: userData.isBanned,
            banReason: userData.banReason,
            banExpiry: normalizeBanExpiryDate(userData.banExpiry),
            bannedAt: userData.isBanned ? new Date() : null,
            responseStatus: userData.responseStatus,
            smsNotificationsEnabled: userData.smsNotificationsEnabled,
            ...(avatar ? { avatar } : {}),
          })
          .$returningId();

        await tx.insert(wallets).values({ userId: row.id });
        return row.id;
      });

      await adminStaffPermissionService.replaceGrants({
        userId,
        permissionIds: permissionIds ?? [],
        grantedByUserId: actorUserId,
        role: userData.role,
      });

      return this.findOne(userId);
    } catch (error) {
      this.throwWriteError(error);
    }
  }

  async update(id: number, data: UpdateData, avatar: string | undefined, actorUserId: number) {
    await this.assertExists(id);

    const { permissionIds, ...userData } = data;

    const payload = patchPayload({
      phone: userData.phone,
      firstName: userData.firstName,
      lastName: userData.lastName,
      email: userData.email,
      username: userData.username,
      role: userData.role,
      status: userData.status,
      isVerified: userData.isVerified,
      isBanned: userData.isBanned,
      banReason: userData.banReason,
      banExpiry: userData.banExpiry !== undefined ? normalizeBanExpiryDate(userData.banExpiry) : undefined,
      responseStatus: userData.responseStatus,
      smsNotificationsEnabled: userData.smsNotificationsEnabled,
      ...(avatar ? { avatar } : {}),
    }) as Record<string, unknown>;

    if (userData.isBanned === true) {
      payload.bannedAt = new Date();
    } else if (userData.isBanned === false) {
      payload.bannedAt = null;
      payload.banReason = null;
      payload.banExpiry = null;
    }

    try {
      if (Object.keys(payload).length > 0) {
        await this.db.instance.update(users).set(payload).where(eq(users.id, id));
      }
      if (userData.isBanned === true) {
        await businessServiceInstance.suspendByOwnerUserId(id);
      }

      if (permissionIds !== undefined || userData.role !== undefined) {
        const [current] = await this.db.instance
          .select({ role: users.role })
          .from(users)
          .where(eq(users.id, id))
          .limit(1);
        const role = current?.role;
        if (role !== "STAFF") {
          await adminStaffPermissionService.replaceGrants({
            userId: id,
            permissionIds: [],
            grantedByUserId: actorUserId,
            role,
          });
        } else if (permissionIds !== undefined) {
          await adminStaffPermissionService.replaceGrants({
            userId: id,
            permissionIds,
            grantedByUserId: actorUserId,
            role,
          });
        }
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

  /**
   * Generate a login OTP for support without sending SMS.
   * Returns otpSession so admin can verify on /admin/support-login without the public OTP flow.
   */
  async createSupportOtp(adminUserId: number, targetUserId: number, actorRole?: string) {
    const [target] = await this.db.instance
      .select({
        id: users.id,
        phone: users.phone,
        role: users.role,
        status: users.status,
        deletedAt: users.deletedAt,
        isBanned: users.isBanned,
        banReason: users.banReason,
        banExpiry: users.banExpiry,
        bannedAt: users.bannedAt,
      })
      .from(users)
      .where(and(eq(users.id, targetUserId), isNull(users.deletedAt)))
      .limit(1);

    if (!target) throw createError(Errors.NotFound);

    if (PRIVILEGED_ROLES.includes(target.role) && actorRole !== "SUPER_ADMIN") {
      throw createError(Errors.Forbidden);
    }

    if (target.id === adminUserId) {
      throw new AppError("برای ورود به حساب خودتان از مسیر عادی استفاده کنید.", 400);
    }

    assertUserCanAccess(target);

    const otpCode = generateRandomCode(6, "number");
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);

    await this.db.instance
      .update(users)
      .set({
        otpCode,
        otpExpiry: expiresAt,
        otpTryCount: 0,
      })
      .where(eq(users.id, target.id));

    const otpSession = await this.jwtUtil.createOtpToken({
      phone: target.phone,
      intent: "/profile",
      meta: { supportLogin: "true", adminUserId: String(adminUserId) },
    });

    await this.db.instance.insert(auditLogs).values({
      actorUserId: adminUserId,
      action: "USER_SUPPORT_OTP_CREATE",
      category: "ADMIN",
      entityType: "USER",
      entityId: target.id,
      metadata: {
        phone: target.phone,
        expiresAt: expiresAt.toISOString(),
        smsSent: false,
      },
    });

    return {
      userId: target.id,
      phone: target.phone,
      otpCode,
      otpSession,
      expiresAt,
      expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
      smsSent: false as const,
    };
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
            persianContainsWhere(
              [users.firstName, users.lastName, users.username, users.email],
              normalizedSearch,
            ),
            this.userIdSearch(normalizedSearch),
          )
        : undefined,
    );
  }

  /** Exact account id when the query is only digits, so "407" finds that user. */
  private userIdSearch(normalizedSearch: string) {
    if (!/^\d{1,15}$/.test(normalizedSearch)) return undefined;
    const id = Number(normalizedSearch);
    if (!Number.isSafeInteger(id) || id <= 0) return undefined;
    return eq(users.id, id);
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
