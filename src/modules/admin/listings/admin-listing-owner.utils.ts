import { and, eq, isNull } from "drizzle-orm";

import { users, wallets } from "@/config";
import { createError, Errors } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError } from "@/core";
import { normalizeIranPhone } from "@/common/utils/phone";
import { assertPhoneNotBlocked, assertUserIdNotBlocked } from "@modules/blocked-phone/blocked-phone.service";

export type ResolveListingOwnerInput = {
  userId?: number;
  ownerPhone?: string | null;
  ownerFirstName?: string | null;
  ownerLastName?: string | null;
};

/**
 * Resolve listing owner for admin create:
 * - userId → must exist
 * - else ownerPhone → find or create (optional first/last name)
 */
export async function resolveOrCreateListingOwner(
  db: DbOrTx,
  input: ResolveListingOwnerInput,
): Promise<number> {
  if (input.userId != null) {
    await assertUserIdNotBlocked(db, input.userId);
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, input.userId), isNull(users.deletedAt)))
      .limit(1);
    if (!row) throw createError(Errors.NotFound);
    return row.id;
  }

  const phone = input.ownerPhone ? normalizeIranPhone(input.ownerPhone) : "";
  if (!phone) {
    throw new AppError("شناسه کاربر یا شماره موبایل مالک الزامی است.", 400);
  }
  await assertPhoneNotBlocked(db, phone);

  const [existing] = await db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(users)
    .where(and(eq(users.phone, phone), isNull(users.deletedAt)))
    .limit(1);

  const firstName = input.ownerFirstName?.trim() || null;
  const lastName = input.ownerLastName?.trim() || null;

  if (existing) {
    const patch: { firstName?: string | null; lastName?: string | null } = {};
    if (firstName && !existing.firstName) patch.firstName = firstName;
    if (lastName && !existing.lastName) patch.lastName = lastName;
    if (Object.keys(patch).length > 0) {
      await db.update(users).set(patch).where(eq(users.id, existing.id));
    }
    return existing.id;
  }

  const [created] = await db
    .insert(users)
    .values({
      phone,
      firstName,
      lastName,
      role: "CUSTOMER",
      status: "ACTIVE",
    })
    .$returningId();

  if (!created?.id) throw createError(Errors.Internal);
  await db.insert(wallets).values({ userId: created.id });
  return created.id;
}
