import { and, desc, eq, isNull, like, or, sql } from "drizzle-orm";

import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { toLatinDigits, normalizeIranPhone } from "@/common/utils/phone";
import { notifications, users, webPushSubscriptions } from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { AdminUtils } from "@modules/admin/admin.utils";
import { notificationServiceInstance } from "@/modules/notification/notification.service";
import { webPushServiceInstance } from "@/modules/web-push/web-push.service";

import type {
  AdminSendWebPushSchemaType,
  AdminWebPushSubscribersQueryType,
} from "@/modules/admin/web-push/admin-web-push.dto";

export class AdminWebPushService {
  constructor(private readonly db: DBService) {}

  stats() {
    return webPushServiceInstance.stats();
  }

  async listSubscribers(query: AdminWebPushSubscribersQueryType) {
    const { page, limit } = query;
    const where = and(isNull(users.deletedAt), this.subscriberSearch(query.search));
    const acceptedAt = sql<string>`min(${webPushSubscriptions.createdAt})`;
    const devices = sql<number>`count(${webPushSubscriptions.id})`;

    const [rows, [totalRow]] = await Promise.all([
      this.db.instance
        .select({
          id: users.id,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
          username: users.username,
          devices,
          acceptedAt,
        })
        .from(webPushSubscriptions)
        .innerJoin(users, eq(users.id, webPushSubscriptions.userId))
        .where(where)
        .groupBy(users.id, users.firstName, users.lastName, users.phone, users.username)
        .orderBy(desc(acceptedAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance
        .select({ total: sql<number>`count(distinct ${users.id})` })
        .from(webPushSubscriptions)
        .innerJoin(users, eq(users.id, webPushSubscriptions.userId))
        .where(where),
    ]);

    return {
      data: rows.map((row) => ({
        id: row.id,
        firstName: row.firstName,
        lastName: row.lastName,
        phone: row.phone,
        username: row.username,
        devices: Number(row.devices) || 0,
        acceptedAt: row.acceptedAt ? new Date(row.acceptedAt).toISOString() : null,
      })),
      pagination: AdminUtils.buildPagination(page, limit, Number(totalRow?.total ?? 0)),
    };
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

  private subscriberSearch(search?: string) {
    const needle = toLatinDigits(search ?? "")
      .trim()
      .replace(/[%_\\]/g, "");
    if (!needle) return undefined;
    return or(
      like(users.phone, `%${needle}%`),
      persianContainsWhere([users.firstName, users.lastName, users.username], needle),
    );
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
