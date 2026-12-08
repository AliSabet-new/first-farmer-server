import { eq } from "drizzle-orm";

import { users } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError } from "@/core";

import { isListingVisibilityExpired, listingExpiresAtFromPublish } from "@modules/listing/listing-feed.utils";

type LifecycleRow = {
  archivedAt: Date | null;
  approvalStatus: string;
  publishedAt: Date | null;
  expiresAt: Date | null;
  promotionDiscountPercent: string | null;
};

export async function assertOwnerNotBanned(db: DbOrTx, userId: number) {
  const [user] = await db.select({ isBanned: users.isBanned }).from(users).where(eq(users.id, userId)).limit(1);
  if (user?.isBanned) throw new AppError("حساب شما مسدود است و امکان تمدید وجود ندارد.", 403);
}

export function assertRenewable(row: LifecycleRow, windowDays: number, entity: string) {
  if (row.archivedAt) throw new AppError(`ابتدا ${entity} را از آرشیو خارج کنید.`, 409);
  if (row.approvalStatus === "REJECTED") throw new AppError(`${entity} رد شده قابل تمدید نیست.`, 403);
  if (row.approvalStatus !== "APPROVED") throw new AppError(`فقط ${entity} تأییدشده قابل تمدید است.`, 403);
  if (!isListingVisibilityExpired(row.publishedAt, windowDays, new Date(), row.expiresAt)) {
    throw new AppError(`این ${entity} هنوز منقضی نشده است.`, 409);
  }
}

export function renewListingPatch(row: LifecycleRow, now: Date, windowDays: number) {
  return {
    publishedAt: now,
    expiresAt: listingExpiresAtFromPublish(now, windowDays),
    status: "ACTIVE" as const,
    lastBumpedAt: null,
    promotionTier: 0,
    promotionUntil: null,
    promotionDiscountPercent: null,
    promotionStyleBadge: null,
    ...(row.promotionDiscountPercent != null ? { discount: null as string | null } : {}),
    updatedAt: now,
  };
}

export function assertArchivable(row: { archivedAt: Date | null }, entity: string) {
  if (row.archivedAt) throw new AppError(`این ${entity} قبلاً آرشیو شده است.`, 409);
}

export function archiveListingPatch(now: Date) {
  return { archivedAt: now, updatedAt: now };
}

export function assertUnarchivable(row: { archivedAt: Date | null }, entity: string) {
  if (!row.archivedAt) throw new AppError(`این ${entity} در آرشیو نیست.`, 409);
}

export function unarchiveListingPatch(now: Date) {
  return { archivedAt: null, updatedAt: now };
}
