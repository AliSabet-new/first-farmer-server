import { and, eq, isNull } from "drizzle-orm";

import { users } from "@/config";
import { ErrorDefinitions, type AnyErrorDefinition } from "@/common";
import { AppError } from "@/core/api/api-response";
import { catchAsync } from "@/core/utils/catch-async";
import { dbServiceInstance, DBService } from "@/core/services/database/database.service";
import { jwtUtilInstance, type JwtUtil } from "@/core/utils/jwt/jwt.utils";
import { assertUserCanAccess } from "@modules/user/user-access.utils";
import { assertPhoneNotBlocked } from "@modules/blocked-phone/blocked-phone.service";

import type { Request } from "express";

export class AuthMiddleware {
  constructor(
    private readonly db: DBService,
    private readonly JWT: JwtUtil,
  ) {}

  private checkExist<T, U extends AnyErrorDefinition>(
    model: T | null | undefined,
    error: U = ErrorDefinitions.Resource.NotFound as U,
  ): asserts model is T {
    if (model == null) {
      throw new AppError(error[0], error[1]);
    }
  }

  private resolveAccessToken(req: Request): string | undefined {
    const auth = req.headers.authorization;
    if (typeof auth === "string" && auth.startsWith("Bearer ")) {
      const token = auth.slice(7).trim();
      if (token) return token;
    }
    const headerToken = req.headers["x-auth-access"];
    if (typeof headerToken === "string" && headerToken.trim()) return headerToken.trim();
    const cookieToken = req.cookies?.["x-auth-access"];
    if (typeof cookieToken === "string" && cookieToken.trim()) return cookieToken.trim();
    return undefined;
  }

  private isValidAccessPayload(payload: unknown): payload is { userId: number; vendorId?: number | null } {
    if (!payload || typeof payload !== "object") return false;
    const userId = (payload as { userId?: unknown }).userId;
    return typeof userId === "number" && Number.isInteger(userId) && userId > 0;
  }

  authenticate = catchAsync(async (req, res, next) => {
    const tk = this.resolveAccessToken(req);

    if (!tk) return next(new AppError(...ErrorDefinitions.Auth.Unauthorized));

    const payload = await this.JWT.verifyAccess(tk);
    if ("error" in payload || !this.isValidAccessPayload(payload)) {
      return next(new AppError(...ErrorDefinitions.Auth.TokenInvalid));
    }

    const [user] = await this.db.instance
      .select({
        id: users.id,
        role: users.role,
        status: users.status,
        deletedAt: users.deletedAt,
        isBanned: users.isBanned,
        banReason: users.banReason,
        banExpiry: users.banExpiry,
        bannedAt: users.bannedAt,
        phone: users.phone,
      })
      .from(users)
      .where(and(eq(users.id, payload.userId), isNull(users.deletedAt)));

    this.checkExist(user);

    try {
      assertUserCanAccess(user);
      await assertPhoneNotBlocked(this.db.instance, user.phone);
    } catch (error) {
      return next(error);
    }

    req.userId = user.id;
    req.role = user.role;
    req.vendorId = payload.vendorId ?? null;

    next();
  });

  authorization = (roles: string | string[]) =>
    catchAsync(async (req, res, next) => {
      if (!req.role) return next(new AppError(...ErrorDefinitions.Auth.Unauthorized));

      const allowedRoles = Array.isArray(roles) ? roles : [roles];

      if (!allowedRoles.includes(req.role)) return next(new AppError(...ErrorDefinitions.Auth.Forbidden));

      next();
    });

  optionalAuth = catchAsync(async (req, res, next) => {
    const tk = this.resolveAccessToken(req);
    if (tk) {
      return this.authenticate(req, res, next);
    }
    next();
  });
}

export const authMiddlewareInstance = new AuthMiddleware(dbServiceInstance, jwtUtilInstance);
