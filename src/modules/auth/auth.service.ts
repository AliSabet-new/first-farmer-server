import { createHash } from "crypto";

import { and, eq, isNull } from "drizzle-orm";

import { tokens, users, vendors, wallets } from "@/config";

import {
  ErrorDefinitions,
  JWT_ACCESS_EXPIRES_IN_MS,
  JWT_REFRESH_EXPIRES_IN_MS,
  MAX_OTP_TRY,
  OTP_EXPIRY_MS,
  resolveOtpIntent,
  sanitizeOtpMeta,
  generateRandomCode,
  type AnyErrorDefinition,
} from "@/common";

import {
  AppError,
  DBService,
  dbServiceInstance,
  EventEmitterService,
  eventEmitterServiceInstance,
  JwtUtil,
  jwtUtilInstance,
} from "@/core";

import type { OtpLoginSchemaType, VerifyOtpSchemaType } from "@modules/auth/auth.dto";
import { assertUserCanAccess } from "@modules/user/user-access.utils";
import { assertPhoneNotBlocked } from "@modules/blocked-phone/blocked-phone.service";
import { referralServiceInstance } from "@modules/referral/referral.service";

export class AuthService {
  constructor(
    private readonly db: DBService,
    private readonly eventEmitter: EventEmitterService,
    private readonly jwtUtil: JwtUtil,
  ) {}

  private checkExist<T, U extends AnyErrorDefinition>(
    model: T | null | undefined,
    error: U = ErrorDefinitions.Resource.NotFound as U,
  ): asserts model is T {
    if (model == null) {
      throw new AppError(error[0], error[1]);
    }
  }

  private hashRefreshToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private isValidRefreshPayload(payload: unknown): payload is { userId: number } {
    if (!payload || typeof payload !== "object") return false;
    const userId = (payload as { userId?: unknown }).userId;
    return typeof userId === "number" && Number.isInteger(userId) && userId > 0;
  }

  private assertCanLogin(user: {
    status: string;
    deletedAt: Date | null;
    isBanned: boolean;
    banReason: string | null;
    banExpiry: Date | null;
    bannedAt: Date | null;
  }) {
    assertUserCanAccess(user);
  }

  async otpLogin({ phone, meta, intent, ip, userAgent }: OtpLoginSchemaType) {
    try {
      await assertPhoneNotBlocked(this.db.instance, phone);
      return await this.db.instance.transaction(async (tx) => {
        const [user] = await tx
          .select()
          .from(users)
          .where(and(eq(users.phone, phone), isNull(users.deletedAt)));

        if (user) this.assertCanLogin(user);

        const validIntent = resolveOtpIntent(intent);
        const safeMeta = sanitizeOtpMeta(meta);
        const issueSession = () =>
          this.jwtUtil.createOtpToken({
            phone,
            ...(validIntent && { intent: validIntent }),
            ...(safeMeta && { meta: safeMeta }),
          });

        const hasValidOtp =
          user?.otpCode != null && user?.otpExpiry != null && user.otpExpiry.getTime() > Date.now();
        if (hasValidOtp) {
          // Reuse existing code (e.g. admin support OTP or user reopened verify). Do not resend SMS.
          return issueSession();
        }

        const otpCode = generateRandomCode(6, "number");
        const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);

        let persisted: { id: number } | undefined;
        if (user) {
          await tx
            .update(users)
            .set({
              otpCode,
              otpTryCount: 0,
              otpExpiry,
            })
            .where(eq(users.phone, phone));
          persisted = { id: user.id };
        } else {
          [persisted] = await tx
            .insert(users)
            .values({
              phone,
              otpCode,
              otpExpiry,
              otpTryCount: 0,
            })
            .$returningId();
          await tx.insert(wallets).values({
            userId: persisted.id,
          });
        }
        this.checkExist(persisted, ErrorDefinitions.Http.Internal);

        this.eventEmitter.emit("sms.otp", { phone, code: otpCode });

        return issueSession();
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }

  async otpVerify(input: VerifyOtpSchemaType) {
    try {
      const session = await this.jwtUtil.verifyOtp(input.otpSession);
      if ("error" in session) {
        throw new AppError(...ErrorDefinitions.Auth.TokenInvalid);
      }

      const [user] = await this.db.instance
        .select()
        .from(users)
        .where(and(eq(users.phone, session.phone), isNull(users.deletedAt)));
      this.checkExist(user, ErrorDefinitions.Auth.Unauthorized);
      this.assertCanLogin(user);
      await assertPhoneNotBlocked(this.db.instance, user.phone);

      if (user.otpTryCount >= MAX_OTP_TRY) {
        throw new AppError(...ErrorDefinitions.Auth.TooManyOtpAttempts);
      }

      const otpExpired =
        user.otpExpiry == null || user.otpExpiry.getTime() <= Date.now();
      if (user.otpCode == null || otpExpired) {
        throw new AppError(...ErrorDefinitions.Validation.WrongCode);
      }

      const submittedCode = String(input.otpCode).trim();
      if (user.otpCode !== submittedCode) {
        // Must commit outside a failing transaction — otherwise try count rolls back.
        const nextTryCount = user.otpTryCount + 1;
        const lockedOut = nextTryCount >= MAX_OTP_TRY;
        await this.db.instance
          .update(users)
          .set(
            lockedOut
              ? {
                  otpTryCount: nextTryCount,
                  otpCode: null,
                  otpExpiry: null,
                }
              : { otpTryCount: nextTryCount },
          )
          .where(eq(users.id, user.id));

        if (lockedOut) {
          throw new AppError(...ErrorDefinitions.Auth.TooManyOtpAttempts);
        }
        throw new AppError(...ErrorDefinitions.Validation.WrongCode);
      }

      return await this.db.instance.transaction(async (tx) => {
        const wasVerified = Boolean(user.isVerified);

        await tx
          .update(users)
          .set({ otpCode: null, otpExpiry: null, otpTryCount: 0, isVerified: true })
          .where(eq(users.id, user.id));

        const intent = resolveOtpIntent(session.intent);
        const meta = sanitizeOtpMeta(session.meta as Record<string, string> | undefined);

        if (!wasVerified && meta?.referralCode) {
          try {
            await referralServiceInstance.applyOnFirstVerify(user.id, meta.referralCode, tx);
          } catch (referralErr) {
            // Never block login on referral failure
            console.warn("[referral] applyOnFirstVerify failed", referralErr);
          }
        }

        try {
          await referralServiceInstance.ensureCode(user.id, tx);
        } catch (codeErr) {
          console.warn("[referral] ensureCode failed", codeErr);
        }

        const [vendorRow] = await tx
          .select({ id: vendors.id })
          .from(vendors)
          .where(eq(vendors.userId, user.id))
          .limit(1);
        const vendorId = vendorRow?.id ?? null;

        const refreshExpiresAt = new Date(Date.now() + JWT_REFRESH_EXPIRES_IN_MS);
        const accessExpiresAt = new Date(Date.now() + JWT_ACCESS_EXPIRES_IN_MS);
        const [accessToken, refreshToken] = await Promise.all([
          this.jwtUtil.createAccessToken({
            userId: user.id,
            role: user.role,
            expiresAt: accessExpiresAt,
            vendorId,
          }),
          this.jwtUtil.createRefreshToken({
            userId: user.id,
            role: user.role,
            expiresAt: refreshExpiresAt,
          }),
        ]);

        await tx.insert(tokens).values({
          tokenHash: this.hashRefreshToken(refreshToken),
          expiresAt: refreshExpiresAt,
          userId: user.id,
          ip: input.ip ?? null,
          userAgent: input.userAgent ?? null,
        });

        this.eventEmitter.emit("auth.activity", {
          userId: user.id,
          type: "VERIFY_OTP",
          ip: input.ip ?? null,
          userAgent: input.userAgent ?? null,
        });

        return {
          accessToken,
          refreshToken,
          intent: intent ?? null,
          meta: meta ?? null,
        };
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }

  async logout({
    refreshToken,
    userId,
    ip,
    userAgent,
  }: {
    refreshToken?: string;
    userId: number;
    ip?: string;
    userAgent?: string;
  }) {
    try {
      await this.db.instance.transaction(async (tx) => {
        if (refreshToken?.trim()) {
          await tx
            .update(tokens)
            .set({ revoked: true })
            .where(eq(tokens.tokenHash, this.hashRefreshToken(refreshToken)));
        }

        this.eventEmitter.emit("auth.activity", {
          userId,
          type: "LOGOUT",
          ip: ip ?? null,
          userAgent: userAgent ?? null,
        });
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }

  async refreshAccessToken(refreshToken: string | undefined) {
    try {
      return await this.db.instance.transaction(async (tx) => {
        if (!refreshToken?.trim()) {
          throw new AppError(...ErrorDefinitions.Auth.TokenInvalid);
        }
        if (refreshToken.length > 4096) {
          throw new AppError(...ErrorDefinitions.Auth.TokenInvalid);
        }

        const payload = await this.jwtUtil.verifyRefresh(refreshToken);
        if ("error" in payload || !this.isValidRefreshPayload(payload)) {
          throw new AppError(...ErrorDefinitions.Auth.TokenInvalid);
        }

        const [tokenRecord] = await tx
          .select()
          .from(tokens)
          .where(and(eq(tokens.tokenHash, this.hashRefreshToken(refreshToken)), eq(tokens.revoked, false)));
        if (!tokenRecord) {
          throw new AppError(...ErrorDefinitions.Auth.TokenExpired);
        }

        const [user] = await tx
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
          .where(eq(users.id, payload.userId));
        this.checkExist(user, ErrorDefinitions.Auth.Unauthorized);
        this.assertCanLogin(user);
        await assertPhoneNotBlocked(tx, user.phone);

        const [vendorRow] = await tx.select({ id: vendors.id }).from(vendors).where(eq(vendors.userId, payload.userId)).limit(1);
        const vendorId = vendorRow?.id ?? null;

        const accessToken = await this.jwtUtil.createAccessToken({
          userId: payload.userId,
          role: user.role,
          expiresAt: new Date(Date.now() + JWT_ACCESS_EXPIRES_IN_MS),
          vendorId,
        });

        return { accessToken };
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }
}

export const authServiceInstance = new AuthService(dbServiceInstance, eventEmitterServiceInstance, jwtUtilInstance);
