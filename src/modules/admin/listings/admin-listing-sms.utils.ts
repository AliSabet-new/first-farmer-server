import { and, eq, isNull } from "drizzle-orm";

import { users } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { eventEmitterServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";

/** Aval `send_message`: SMS + in-app after admin creates a listing (default on). */
export async function maybeSendAdminListingCreatedSms(input: {
  db: DbOrTx;
  userId: number;
  listingId: number;
  title: string;
  kind: "owner-product" | "classified";
  sendSms?: boolean;
}) {
  if (input.sendSms === false) return;

  const [owner] = await input.db
    .select({ phone: users.phone })
    .from(users)
    .where(and(eq(users.id, input.userId), isNull(users.deletedAt)))
    .limit(1);

  if (!owner?.phone) return;

  eventEmitterServiceInstance.emit("sms.listingApproved", {
    phone: owner.phone,
    title: input.title,
    id: input.listingId,
    kind: input.kind,
  });

  const actionUrl =
    input.kind === "owner-product"
      ? `/profile/products/${input.listingId}`
      : `/profile/ads/${input.listingId}`;

  void notificationServiceInstance
    .createForUser(input.userId, {
      type: "LISTING_APPROVAL",
      title: input.kind === "owner-product" ? "محصول شما ثبت شد" : "آگهی شما ثبت شد",
      message:
        input.kind === "owner-product"
          ? `محصول شما «${input.title}» با موفقیت در اپلیکیشن اول کشاورز ثبت شد.`
          : `آگهی شما «${input.title}» با موفقیت در اپلیکیشن اول کشاورز ثبت شد.`,
      actionUrl,
    })
    .catch(() => {});
}
