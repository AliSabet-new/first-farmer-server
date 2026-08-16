import { and, eq, isNull } from "drizzle-orm";

import { users } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { notificationServiceInstance } from "@modules/notification/notification.service";
import { smsServiceInstance } from "@/modules/sms/sms.listener";

type ListingKind = "owner-product" | "classified";

const profileActionUrl = (kind: ListingKind, listingId: number) =>
  kind === "owner-product" ? `/profile/products/${listingId}` : `/profile/ads/${listingId}`;

const publicActionUrl = (kind: ListingKind, listingId: number) =>
  kind === "owner-product" ? `/products/${listingId}` : `/ads/${listingId}`;

function listingLabel(kind: ListingKind, title: string) {
  const trimmed = title.trim();
  if (trimmed) return trimmed;
  return kind === "owner-product" ? "محصول" : "آگهی";
}

function createApproveMessage(kind: ListingKind, title: string) {
  return kind === "owner-product"
    ? `محصول شما «${title}» با موفقیت در اپلیکیشن اول کشاورز ثبت و منتشر شد. برای پیگیری به مدیریت محصولات من مراجعه کنید.`
    : `آگهی شما «${title}» با موفقیت در اپلیکیشن اول کشاورز ثبت و منتشر شد. برای پیگیری به مدیریت آگهی‌های من مراجعه کنید.`;
}

function editApproveMessage(kind: ListingKind, title: string) {
  return kind === "owner-product"
    ? `ویرایش محصول شما «${title}» با موفقیت ثبت و منتشر شد. برای پیگیری به مدیریت محصولات من مراجعه کنید.`
    : `ویرایش آگهی شما «${title}» با موفقیت ثبت و منتشر شد. برای پیگیری به مدیریت آگهی‌های من مراجعه کنید.`;
}

function rejectMessage(kind: ListingKind, title: string, isFirstTime: boolean, rejectReason?: string | null) {
  const base = isFirstTime
    ? kind === "owner-product"
      ? `محصول شما «${title}» پس از بررسی تایید نشد. جهت مشاهده دلایل رد و اعمال اصلاحات به مدیریت محصولات من مراجعه کنید.`
      : `آگهی شما «${title}» پس از بررسی تایید نشد. جهت مشاهده دلایل رد و اعمال اصلاحات به مدیریت آگهی‌های من مراجعه کنید.`
    : kind === "owner-product"
      ? `ویرایش محصول شما «${title}» پس از بررسی تایید نشد. جهت مشاهده دلایل رد به مدیریت محصولات من مراجعه کنید.`
      : `ویرایش آگهی شما «${title}» پس از بررسی تایید نشد. جهت مشاهده دلایل رد به مدیریت آگهی‌های من مراجعه کنید.`;
  const reason = rejectReason?.trim();
  return reason ? `${base}\nدلیل: ${reason}` : base;
}

async function resolveOwnerPhone(
  db: DbOrTx,
  userId: number,
  contactPhone?: string | null,
): Promise<string | null> {
  const [owner] = await db
    .select({ phone: users.phone })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  return owner?.phone?.trim() || contactPhone?.trim() || null;
}

function toScheduledAt(publishedAt?: Date | string | null): string | undefined {
  if (!publishedAt) return undefined;
  const date = publishedAt instanceof Date ? publishedAt : new Date(publishedAt);
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) return undefined;
  return date.toISOString();
}

/**
 * Aval/main admin create (`send_message`):
 * - in-app + SMS on first create
 * - if publishedAt is in the future, send the schedule pattern (date/hour) instead of verified
 */
export async function notifyAdminListingCreated(input: {
  db: DbOrTx;
  userId: number;
  listingId: number;
  title: string;
  kind: ListingKind;
  sendSms?: boolean;
  publishedAt?: Date | string | null;
  contactPhone?: string | null;
}) {
  if (input.sendSms === false) {
    console.info("[SMS] admin create skipped: sendSms=false", {
      kind: input.kind,
      listingId: input.listingId,
    });
    return;
  }

  const title = listingLabel(input.kind, input.title);
  const actionUrl = profileActionUrl(input.kind, input.listingId);

  void notificationServiceInstance
    .createForUser(input.userId, {
      type: "LISTING_APPROVAL",
      title: input.kind === "owner-product" ? "محصول شما تایید شد" : "آگهی شما تایید شد",
      message: createApproveMessage(input.kind, title),
      actionUrl,
    })
    .catch((error) => {
      console.error("[SMS] in-app listing notify failed:", error instanceof Error ? error.message : error);
    });

  const phone = await resolveOwnerPhone(input.db, input.userId, input.contactPhone);
  if (!phone) {
    console.warn("[SMS] admin create skipped: owner phone missing", {
      kind: input.kind,
      listingId: input.listingId,
      userId: input.userId,
    });
    return;
  }

  await smsServiceInstance.sendListingApproved({
    phone,
    title,
    id: input.listingId,
    kind: input.kind,
    scheduledAt: toScheduledAt(input.publishedAt),
  });
}

/**
 * Aval/main admin update: in-app only (`sendExternal: false`).
 * SMS is never sent again after the first admin create.
 */
export async function notifyAdminListingChanged(input: {
  userId: number;
  listingId: number;
  title: string;
  kind: ListingKind;
  approvalStatus?: string | null;
  previousApprovalStatus?: string | null;
  rejectReason?: string | null;
  isFirstTime?: boolean;
}) {
  const title = listingLabel(input.kind, input.title);
  const actionUrl = profileActionUrl(input.kind, input.listingId);
  const isFirstTime = Boolean(input.isFirstTime);
  const rejected = input.approvalStatus === "REJECTED";

  if (rejected) {
    void notificationServiceInstance
      .createForUser(input.userId, {
        type: "SYSTEM",
        title: input.kind === "owner-product" ? "محصول شما رد شد" : "آگهی شما رد شد",
        message: rejectMessage(input.kind, title, isFirstTime, input.rejectReason),
        actionUrl,
      })
      .catch(() => {});
    return;
  }

  void notificationServiceInstance
    .createForUser(input.userId, {
      type: "LISTING_APPROVAL",
      title: input.kind === "owner-product" ? "محصول شما تایید شد" : "آگهی شما تایید شد",
      message: isFirstTime
        ? createApproveMessage(input.kind, title)
        : editApproveMessage(input.kind, title),
      actionUrl,
    })
    .catch(() => {});
}

/** @deprecated Use notifyAdminListingChanged */
export const notifyAdminListingApprovalUpdated = notifyAdminListingChanged;

/** @deprecated Use notifyAdminListingCreated */
export const maybeSendAdminListingCreatedSms = notifyAdminListingCreated;

export { publicActionUrl, profileActionUrl };
