import { and, count, desc, eq, isNull, or } from "drizzle-orm";

import { notifications } from "@/config";
import { ErrorDefinitions } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { type WebSocketGateway, webSocketGatewayInstance } from "@/gateway";

import type { NotificationListQueryType } from "@modules/notification/notification.dto";

const LIST_COLUMNS = {
  id: notifications.id,
  type: notifications.type,
  status: notifications.status,
  title: notifications.title,
  message: notifications.message,
  actionUrl: notifications.actionUrl,
  metadata: notifications.metadata,
  readAt: notifications.readAt,
  createdAt: notifications.createdAt,
};

const WS_EVENTS = {
  MARK_READ: "notification:mark-read",
  MARK_ALL_READ: "notification:mark-all-read",
  UNREAD_COUNT: "notification:unread-count",
  READ_CONFIRMED: "notification:read-confirmed",
  ALL_READ_CONFIRMED: "notification:all-read-confirmed",
  PRIVATE: "notification:private",
} as const;

type CreateUserNotificationInput = {
  type: (typeof notifications.$inferInsert)["type"];
  title: string;
  message: string;
  actionUrl?: string | null;
  metadata?: Record<string, unknown> | null;
};

export class NotificationService {
  constructor(
    private readonly db: DBService,
    private readonly gateway: WebSocketGateway,
  ) {}

  async list(userId: number, query: NotificationListQueryType) {
    const { page, limit, type, unreadOnly } = query;

    const where = and(
      isNull(notifications.deletedAt),
      or(eq(notifications.userId, userId), isNull(notifications.userId)),
      type ? eq(notifications.type, type) : undefined,
      unreadOnly ? eq(notifications.status, "UNREAD") : undefined,
    );

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(LIST_COLUMNS)
        .from(notifications)
        .where(where)
        .orderBy(desc(notifications.createdAt))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(notifications).where(where),
    ]);

    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page + 1 < totalPages,
        hasPreviousPage: page > 0,
      },
    };
  }

  async getOne(userId: number, id: number) {
    const [row] = await this.db.instance
      .select(LIST_COLUMNS)
      .from(notifications)
      .where(
        and(
          eq(notifications.id, id),
          isNull(notifications.deletedAt),
          or(eq(notifications.userId, userId), isNull(notifications.userId)),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  async markAsRead(userId: number, id: number) {
    const row = await this.getOne(userId, id);

    if (row.status === "READ") return row;

    await this.db.instance
      .update(notifications)
      .set({ status: "READ", readAt: new Date() })
      .where(
        and(
          eq(notifications.id, id),
          or(eq(notifications.userId, userId), isNull(notifications.userId)),
        ),
      );

    return { ...row, status: "READ" as const, readAt: new Date() };
  }

  async markAllAsRead(userId: number) {
    const result = await this.db.instance
      .update(notifications)
      .set({ status: "READ", readAt: new Date() })
      .where(
        and(
          eq(notifications.status, "UNREAD"),
          isNull(notifications.deletedAt),
          or(eq(notifications.userId, userId), isNull(notifications.userId)),
        ),
      );

    return { marked: result[0].affectedRows ?? 0 };
  }

  async unreadCount(userId: number) {
    const [{ total }] = await this.db.instance
      .select({ total: count() })
      .from(notifications)
      .where(
        and(
          eq(notifications.status, "UNREAD"),
          isNull(notifications.deletedAt),
          or(eq(notifications.userId, userId), isNull(notifications.userId)),
        ),
      );

    return { unread: total };
  }

  registerSocketHandlers() {
    const io = this.gateway.server();

    io.on("connection", (socket) => {
      const userId = Number(socket.data.userId);
      if (!userId) return;

      this.unreadCount(userId).then((data) => {
        socket.emit(WS_EVENTS.UNREAD_COUNT, data);
      });

      socket.on(WS_EVENTS.MARK_READ, async (notificationId: number) => {
        try {
          const result = await this.markAsRead(userId, notificationId);
          socket.emit(WS_EVENTS.READ_CONFIRMED, result);
          this.pushUnreadCount(userId);
        } catch {
          socket.emit("notification:error", { message: "اعلان یافت نشد." });
        }
      });

      socket.on(WS_EVENTS.MARK_ALL_READ, async () => {
        try {
          const result = await this.markAllAsRead(userId);
          socket.emit(WS_EVENTS.ALL_READ_CONFIRMED, result);
          this.pushUnreadCount(userId);
        } catch {
          socket.emit("notification:error", { message: "خطا در خواندن اعلان‌ها." });
        }
      });

      socket.on(WS_EVENTS.UNREAD_COUNT, async () => {
        this.pushUnreadCount(userId);
      });
    });
  }

  async pushUnreadCount(userId: number) {
    const data = await this.unreadCount(userId);
    this.gateway.emitToUser(String(userId), WS_EVENTS.UNREAD_COUNT, data);
  }

  async createForUser(userId: number, input: CreateUserNotificationInput) {
    const [inserted] = await this.db.instance
      .insert(notifications)
      .values({
        userId,
        type: input.type,
        title: input.title,
        message: input.message,
        actionUrl: input.actionUrl ?? null,
        metadata: input.metadata ?? null,
      })
      .$returningId();

    const [row] = await this.db.instance
      .select(LIST_COLUMNS)
      .from(notifications)
      .where(eq(notifications.id, inserted.id))
      .limit(1);

    if (row) {
      this.gateway.emitToUser(String(userId), WS_EVENTS.PRIVATE, row);
      await this.pushUnreadCount(userId);
    }

    return row ?? null;
  }
}

export const notificationServiceInstance = new NotificationService(dbServiceInstance, webSocketGatewayInstance);
