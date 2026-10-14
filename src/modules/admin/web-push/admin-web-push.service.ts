import { and, eq, isNull } from "drizzle-orm";

import { normalizeIranPhone } from "@/common/utils/phone";
import { notifications, users } from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@/modules/notification/notification.service";
import { webPushServiceInstance } from "@/modules/web-push/web-push.service";

import type { AdminSendWebPushSchemaType } from "@/modules/admin/web-push/admin-web-push.dto";

export class AdminWebPushService {
  constructor(private readonly db: DBService) {}

  stats() {
    return webPushServiceInstance.stats();
  }

  async send(data: AdminSendWebPushSchemaType) {
    const actionUrl = data.actionUrl?.trim() || "/";
    if (data.audience === "public") {
      await this.db.instance.insert(notifications).values({
        userId: null,
        type: "SYSTEM",
        title: data.title,
        message: data.message,
        actionUrl,
      });
      const delivery = await webPushServiceInstance.sendToAll({
        title: data.title,
        body: data.message,
        url: actionUrl,
      });
      return { audience: "public" as const, ...delivery };
    }

    const userId = await this.resolveUserId(data);
    await notificationServiceInstance.createForUser(userId, {
      type: "SYSTEM",
      title: data.title,
      message: data.message,
      actionUrl,
      webPush: true,
    });
    return { audience: "user" as const, userId };
  }

  private async resolveUserId(data: AdminSendWebPushSchemaType) {
    if (data.userId) {
      const [row] = await this.db.instance
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, data.userId), isNull(users.deletedAt)))
        .limit(1);
      if (!row) throw new AppError("کاربر پیدا نشد.", 404);
      return row.id;
    }

    const phone = normalizeIranPhone(data.phone ?? "");
    if (!phone) throw new AppError("شماره کاربر معتبر نیست.", 400);
    const [row] = await this.db.instance
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.phone, phone), isNull(users.deletedAt)))
      .limit(1);
    if (!row) throw new AppError("کاربری با این شماره پیدا نشد.", 404);
    return row.id;
  }
}

export const adminWebPushServiceInstance = new AdminWebPushService(dbServiceInstance);
