import { eq } from "drizzle-orm";

import { users } from "@/config";
import { AppError, type DBService } from "@/core";
import { normalizeIranPhone } from "@/common/utils/phone";
import { assertNationalIdAvailableForUser } from "@modules/business/national-id-uniqueness.utils";
import { isValidIranianNationalId } from "@modules/business/supplier-trust.dto";
import { zohalShahkarInquiry } from "@modules/identity/zohal.client";

import type { ShahkarCheckBodySchemaType } from "@modules/identity/identity.dto";

export class IdentityService {
  constructor(private readonly db: DBService) {}

  async requireUserPhone(userId: number): Promise<string> {
    const [row] = await this.db.instance
      .select({ phone: users.phone })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const phone = row?.phone?.trim();
    if (!phone) {
      throw new AppError("شماره موبایل حساب کاربری یافت نشد.", 400);
    }
    return normalizeIranPhone(phone);
  }

  /**
   * Shahkar: national ID vs mobile (defaults to account phone).
   * Also enforces national-id uniqueness across suppliers/providers.
   */
  async checkShahkarForUser(
    userId: number,
    body: ShahkarCheckBodySchemaType,
    options?: { requireMatch?: boolean },
  ) {
    const requireMatch = options?.requireMatch !== false;
    const nationalId = body.nationalId.trim();
    if (!isValidIranianNationalId(nationalId)) {
      throw new AppError("کد ملی نامعتبر است.", 400);
    }

    await assertNationalIdAvailableForUser(this.db.instance, nationalId, userId);

    const mobile = body.mobile?.trim()
      ? normalizeIranPhone(body.mobile)
      : await this.requireUserPhone(userId);

    const result = await zohalShahkarInquiry(mobile, nationalId);
    if (requireMatch && !result.matched) {
      throw new AppError(
        "کد ملی با شماره موبایل مطابقت ندارد. از کد ملی و شماره متعلق به یک نفر استفاده کنید.",
        400,
      );
    }

    return {
      matched: result.matched,
      nationalId: result.nationalId,
      mobile: result.mobile,
      provider: result.provider,
      message: result.matched
        ? "کد ملی با شماره موبایل مطابقت دارد."
        : "کد ملی با شماره موبایل مطابقت ندارد.",
    };
  }

  /** Server-side gate used on application submit. */
  async assertNationalIdMatchesUserPhone(userId: number, nationalIdRaw: string) {
    return this.checkShahkarForUser(userId, { nationalId: nationalIdRaw }, { requireMatch: true });
  }
}
