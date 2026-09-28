import { and, desc, eq, isNull, sql } from "drizzle-orm";

import { referralCodes, referrals, users } from "@/config";
import { CLIENT_URL, generateRandomCode } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { normalizeIranPhone } from "@/common/utils/phone";
import { walletServiceInstance, WalletService } from "@modules/wallet/wallet.service";

import {
  REFERRAL_BONUS_AMOUNT,
  REFERRAL_CODE_LENGTH,
  REFERRAL_MAX_INVITES,
} from "@modules/referral/referral.constants";

const normalizeCode = (raw: string) =>
  String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

const clientOrigin = () =>
  (CLIENT_URL.split(",")[0] || "https://avalkeshavarz.ir").replace(/\/$/, "");

/** Sign-in deep link. ?ref= applies the code; backlink sends the new user to the app download page. */
export function buildReferralSharePath(code: string) {
  const params = new URLSearchParams({
    ref: code,
    backlink: "/download",
  });
  return `/auth/signin?${params.toString()}`;
}

export function buildReferralShareUrl(code: string) {
  return `${clientOrigin()}${buildReferralSharePath(code)}`;
}

export class ReferralService {
  constructor(
    private readonly db: DBService,
    private readonly wallet: WalletService,
  ) {}

  async ensureCode(userId: number, tx: DbOrTx = this.db.instance) {
    const [existing] = await tx
      .select()
      .from(referralCodes)
      .where(and(eq(referralCodes.userId, userId), isNull(referralCodes.deletedAt)))
      .limit(1);
    if (existing) return existing;

    for (let attempt = 0; attempt < 8; attempt++) {
      const code = generateRandomCode(REFERRAL_CODE_LENGTH, "string").toUpperCase();
      try {
        const [inserted] = await tx
          .insert(referralCodes)
          .values({
            userId,
            code,
            maxInvites: REFERRAL_MAX_INVITES,
            inviteCount: 0,
          })
          .$returningId();
        const [row] = await tx
          .select()
          .from(referralCodes)
          .where(eq(referralCodes.id, inserted.id))
          .limit(1);
        if (row) return row;
      } catch {
        // unique collision — retry
      }
    }
    throw new AppError("ایجاد کد دعوت ناموفق بود.", 500);
  }

  async getMine(userId: number) {
    const codeRow = await this.ensureCode(userId);
    const wallet = await this.wallet.getWallet(userId);
    const remaining = Math.max(0, codeRow.maxInvites - codeRow.inviteCount);
    const sharePath = buildReferralSharePath(codeRow.code);
    const shareUrl = buildReferralShareUrl(codeRow.code);
    return {
      code: codeRow.code,
      maxInvites: codeRow.maxInvites,
      inviteCount: codeRow.inviteCount,
      remainingInvites: remaining,
      invitesCompleted: remaining === 0,
      bonusPerInvite: REFERRAL_BONUS_AMOUNT,
      bonusBalance: wallet.bonusBalance,
      sharePath,
      shareUrl,
    };
  }

  /** People who registered with this user's invite code. */
  async listInvitees(userId: number) {
    const rows = await this.db.instance
      .select({
        id: referrals.id,
        userId: users.id,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: users.phone,
        joinedAt: referrals.createdAt,
        bonusAmount: referrals.bonusAmount,
      })
      .from(referrals)
      .innerJoin(users, eq(users.id, referrals.inviteeUserId))
      .where(
        and(
          eq(referrals.referrerUserId, userId),
          isNull(referrals.deletedAt),
          isNull(users.deletedAt),
        ),
      )
      .orderBy(desc(referrals.createdAt), desc(referrals.id));

    return rows.map((row) => {
      const name = [row.firstName, row.lastName].filter(Boolean).join(" ").trim();
      return {
        id: row.id,
        userId: row.userId,
        name: name || "کاربر اول کشاورز",
        phone: row.phone,
        joinedAt: row.joinedAt,
        bonusAmount: Number(row.bonusAmount),
      };
    });
  }

  /**
   * Invite target must be a brand-new phone — not already registered.
   */
  async assertInvitePhoneIsNew(userId: number, rawPhone: string) {
    const phone = normalizeIranPhone(rawPhone);
    if (!/^09\d{9}$/.test(phone)) {
      throw new AppError("شماره موبایل معتبر نیست.", 400);
    }

    const [self] = await this.db.instance
      .select({ phone: users.phone })
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);
    if (self?.phone && normalizeIranPhone(self.phone) === phone) {
      throw new AppError("نمی‌توانید خودتان را دعوت کنید.", 400);
    }

    const [existing] = await this.db.instance
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.phone, phone), isNull(users.deletedAt)))
      .limit(1);

    if (existing) {
      throw new AppError(
        "این شماره قبلاً در سیستم ثبت شده است. فقط کاربران جدید قابل دعوت هستند.",
        409,
      );
    }

    return { ok: true as const, phone };
  }

  /**
   * Apply referral on first OTP verify only.
   * Credits bonus to both sides; silent no-op when code missing/invalid/exhausted.
   */
  async applyOnFirstVerify(inviteeUserId: number, rawCode: string | undefined, tx: DbOrTx) {
    const code = normalizeCode(rawCode ?? "");
    if (!code) return { applied: false as const, reason: "missing" as const };

    const [already] = await tx
      .select({ id: referrals.id })
      .from(referrals)
      .where(eq(referrals.inviteeUserId, inviteeUserId))
      .limit(1);
    if (already) return { applied: false as const, reason: "already_referred" as const };

    const [codeRow] = await tx
      .select()
      .from(referralCodes)
      .where(and(eq(referralCodes.code, code), isNull(referralCodes.deletedAt)))
      .limit(1)
      .for("update");
    if (!codeRow) return { applied: false as const, reason: "invalid" as const };
    if (codeRow.userId === inviteeUserId) {
      return { applied: false as const, reason: "self" as const };
    }
    if (codeRow.inviteCount >= codeRow.maxInvites) {
      return { applied: false as const, reason: "exhausted" as const };
    }

    const [referrer] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, codeRow.userId), isNull(users.deletedAt)))
      .limit(1);
    if (!referrer) return { applied: false as const, reason: "invalid" as const };

    await tx
      .update(referralCodes)
      .set({
        inviteCount: sql`${referralCodes.inviteCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(referralCodes.id, codeRow.id));

    const [refInserted] = await tx
      .insert(referrals)
      .values({
        referrerUserId: codeRow.userId,
        inviteeUserId,
        code,
        bonusAmount: REFERRAL_BONUS_AMOUNT.toFixed(2),
        status: "COMPLETED",
      })
      .$returningId();

    const referralId = refInserted.id;
    const amount = REFERRAL_BONUS_AMOUNT;

    await this.wallet.creditBonus(codeRow.userId, amount, "هدیه دعوت دوست", {
      referenceCode: `REF-R-${referralId}`,
      referenceType: "REFERRAL_BONUS",
      referenceId: referralId,
      tx,
    });
    await this.wallet.creditBonus(inviteeUserId, amount, "هدیه ثبت‌نام با کد دعوت", {
      referenceCode: `REF-I-${referralId}`,
      referenceType: "REFERRAL_BONUS",
      referenceId: referralId,
      tx,
    });

    return {
      applied: true as const,
      referralId,
      bonusAmount: amount,
      referrerUserId: codeRow.userId,
    };
  }
}

export const referralServiceInstance = new ReferralService(
  dbServiceInstance,
  walletServiceInstance,
);
