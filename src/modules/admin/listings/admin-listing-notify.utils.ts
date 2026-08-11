import { and, eq, isNull } from "drizzle-orm";

import { users } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { eventEmitterServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";

type ListingKind = "owner-product" | "classified";

const profileActionUrl = (kind: ListingKind, listingId: number) =>
  kind === "owner-product" ? `/profile/products/${listingId}` : `/profile/ads/${listingId}`;

const publicActionUrl = (kind: ListingKind, listingId: number) =>
  kind === "owner-product" ? `/products/${listingId}` : `/ads/${listingId}`;

async function resolveOwnerPhone(
  db: DbOrTx,
  userId: number,
  contactPhone?: string | null,
): Promise<string | null> {
  if (contactPhone?.trim()) return contactPhone.trim();

  const [owner] = await db
    .select({ phone: users.phone })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);

  return owner?.phone?.trim() || null;
}

/**
 * Aval/main `send_message` on admin create:
 * when enabled → in-app notification + SMS (no SMS on later edits/approvals).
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
  if (input.sendSms === false) return;

  const title = input.title.trim() || (input.kind === "owner-product" ? "محصول" : "آگهی");
  const actionUrl = profileActionUrl(input.kind, input.listingId);

  void notificationServiceInstance
    .createForUser(input.userId, {
      type: "LISTING_APPROVAL",
      title: input.kind === "owner-product" ? "محصول شما ثبت شد" : "آگهی شما ثبت شد",
      message:
        input.kind === "owner-product"
          ? `محصول شما «${title}» با موفقیت در اپلیکیشن اول کشاورز ثبت و منتشر شد.`
          : `آگهی شما «${title}» با موفقیت در اپلیکیشن اول کشاورز ثبت و منتشر شد.`,
      actionUrl,
    })
    .catch(() => {});

  const phone = await resolveOwnerPhone(input.db, input.userId, input.contactPhone);
  if (!phone) return;

  const publishedAt =
    input.publishedAt instanceof Date
      ? input.publishedAt
      : input.publishedAt
        ? new Date(input.publishedAt)
        : null;
  const scheduledAt =
    publishedAt && !Number.isNaN(publishedAt.getTime()) && publishedAt.getTime() > Date.now()
      ? publishedAt.toISOString()
      : undefined;

  eventEmitterServiceInstance.emit("sms.listingApproved", {
    phone,
    title,
    id: input.listingId,
    kind: input.kind,
    scheduledAt,
  });
}

/** Admin edit / approval changes: in-app only (main `sendExternal: false`). */
export async function notifyAdminListingApprovalUpdated(input: {
  userId: number;
  listingId: number;
  title: string;
  kind: ListingKind;
  approvalStatus: "APPROVED" | "REJECTED";
  previousStatus?: string | null;
  rejectReason?: string | null;
}) {
  if (input.previousStatus === input.approvalStatus) return;

  const label = input.title.trim() || (input.kind === "owner-product" ? "محصول" : "آگهی");
  const actionUrl = profileActionUrl(input.kind, input.listingId);

  if (input.approvalStatus === "APPROVED") {
    void notificationServiceInstance
      .createForUser(input.userId, {
        type: "LISTING_APPROVAL",
        title: input.kind === "owner-product" ? "محصول شما تایید شد" : "آگهی شما تایید شد",
        message:
          input.kind === "owner-product"
            ? `ویرایش محصول شما «${label}» با موفقیت ثبت و منتشر شد.`
            : `ویرایش آگهی شما «${label}» با موفقیت ثبت و منتشر شد.`,
        actionUrl,
      })
      .catch(() => {});
    return;
  }

  const rejectReason = input.rejectReason?.trim();
  void notificationServiceInstance
    .createForUser(input.userId, {
      type: "SYSTEM",
      title: input.kind === "owner-product" ? "محصول شما رد شد" : "آگهی شما رد شد",
      message:
        input.kind === "owner-product"
          ? `ثبت «${label}» تایید نشد.${rejectReason ? `\nدلیل: ${rejectReason}` : ""}`
          : `آگهی «${label}» تایید نشد.${rejectReason ? `\nدلیل: ${rejectReason}` : ""}`,
      actionUrl,
    })
    .catch(() => {});
}

/** @deprecated Use notifyAdminListingCreated */
export const maybeSendAdminListingCreatedSms = notifyAdminListingCreated;

export { publicActionUrl, profileActionUrl };
