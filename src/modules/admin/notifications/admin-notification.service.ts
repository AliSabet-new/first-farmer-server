import { and, asc, count, desc, eq, isNotNull, isNull, like, or } from "drizzle-orm";

import { notifications } from "@/config";
import { Errors, createError, patchPayload } from "@/common";
import { DBService, dbServiceInstance } from "@/core";
import { type WebSocketGateway, webSocketGatewayInstance } from "@/gateway";

import { AdminUtils } from "@modules/admin/admin.utils";
import { DETAIL_COLUMNS, LIST_COLUMNS, SORT_MAP, WS_EVENTS } from "@modules/admin/notifications/admin-notification.constants";
import { notificationServiceInstance } from "@modules/notification/notification.service";

import type {
  CreateNotificationBodyType,
  FindNotificationsQueryType,
  UpdateNotificationBodyType,
} from "@modules/admin/notifications/admin-notification.dto";

export class AdminNotificationService {
  constructor(
    private readonly db: DBService,
    private readonly gateway: WebSocketGateway,
  ) {}

  async find(query: FindNotificationsQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(LIST_COLUMNS)
        .from(notifications)
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(notifications).where(where),
    ]);

    return { data, pagination: AdminUtils.buildPagination(page, limit, total) };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select(DETAIL_COLUMNS)
      .from(notifications)
      .where(eq(notifications.id, id))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
    return row;
  }

  async create(data: CreateNotificationBodyType) {
    const [row] = await this.db.instance
      .insert(notifications)
      .values({
        userId: data.userId ?? null,
        type: data.type,
        title: data.title,
        message: data.message,
        actionUrl: data.actionUrl ?? null,
        metadata: data.metadata ?? null,
      })
      .$returningId();

    const notification = await this.findOne(row.id);

    this.broadcast(notification);

    return notification;
  }

  async update(id: number, data: UpdateNotificationBodyType) {
    await this.assertExists(id);

    const payload: Record<string, unknown> = patchPayload({
      type: data.type,
      title: data.title,
      message: data.message,
      actionUrl: data.actionUrl,
      metadata: data.metadata,
    });

    if (data.status !== undefined) {
      payload.status = data.status;
      payload.readAt = data.status === "READ" ? new Date() : null;
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(notifications).set(payload).where(eq(notifications.id, id));
    }

    return this.findOne(id);
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance
      .update(notifications)
      .set({ deletedAt: new Date() })
      .where(eq(notifications.id, id));
    return { id, deleted: true };
  }

  private broadcast(notification: Record<string, unknown>) {
    const userId = notification.userId as number | null;

    if (userId) {
      this.gateway.emitToUser(String(userId), WS_EVENTS.PRIVATE, notification);
      notificationServiceInstance.pushUnreadCount(userId);
    } else {
      this.gateway.emit(WS_EVENTS.PUBLIC, notification);
    }
  }

  private buildFilters(query: FindNotificationsQueryType) {
    const { search, type, status, userId, scope } = query;

    return and(
      isNull(notifications.deletedAt),
      type ? eq(notifications.type, type) : undefined,
      status ? eq(notifications.status, status) : undefined,
      userId ? eq(notifications.userId, userId) : undefined,
      scope === "private" ? isNotNull(notifications.userId) : undefined,
      scope === "public" ? isNull(notifications.userId) : undefined,
      search
        ? or(like(notifications.title, `%${search}%`), like(notifications.message, `%${search}%`))
        : undefined,
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(eq(notifications.id, id), isNull(notifications.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }
}

export const adminNotificationService = new AdminNotificationService(dbServiceInstance, webSocketGatewayInstance);
