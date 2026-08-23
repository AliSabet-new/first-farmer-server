import { and, asc, count, desc, eq, gt, inArray, isNull, lt, ne, sql } from "drizzle-orm";

import { conversationMembers, conversationMessages, conversations } from "@/config";
import { ErrorDefinitions } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { type WebSocketGateway, webSocketGatewayInstance } from "@/gateway";

import {
  CONVERSATION_WS_EVENTS,
  MESSAGE_SELECT,
} from "@modules/conversation/conversation.constants";
import type { MarkReadSchemaType, MessagesQuerySchemaType, SendMessageSchemaType } from "@modules/conversation/conversation.dto";
import { isUserViewingConversation } from "@modules/conversation/conversation-presence";
import { buildMessagePreview, parseMessageMetadata } from "@modules/conversation/conversation.utils";
import { OFFICIAL_CHANNEL, ensureOfficialMembership, isAdminRole } from "@modules/conversation/official-channel";

type ConversationAccess = {
  conversationId: number;
  publicId: string;
  kind: (typeof conversations.$inferSelect)["kind"];
};

const toWebPublicPath = (raw: string) =>
  toPublicStoragePath(raw)?.replace(/^\//, "") ??
  raw.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");

const parseAttachmentMetadata = parseMessageMetadata;

const INVALID_ATTACHMENT_PATH = /^(blob:|data:)/i;

/** Fix legacy/double-encoded attachment metadata so clients can resolve media. */
const normalizeMessageRow = <T extends { kind: string; metadata: unknown }>(row: T): T => {
  if (row.kind !== "ATTACHMENT") return row;

  const meta = parseAttachmentMetadata(row.metadata);
  if (!meta) return { ...row, metadata: null } as T;

  const rawPath = meta.filePath ?? meta.url ?? meta.path;
  if (typeof rawPath !== "string" || !rawPath.trim() || INVALID_ATTACHMENT_PATH.test(rawPath.trim())) {
    return { ...row, metadata: meta } as T;
  }

  const filePath = toWebPublicPath(rawPath);
  return {
    ...row,
    metadata: {
      ...meta,
      filePath,
    },
  } as T;
};

export class ConversationMessageService {
  constructor(
    private readonly db: DBService,
    private readonly gateway: WebSocketGateway,
  ) {}

  async listMessages(userId: number, publicId: string, query: MessagesQuerySchemaType) {
    const access = await this.requireMembership(userId, publicId);
    const { before, after, limit } = query;

    if (before != null && after != null) {
      throw new AppError("فقط یکی از پارامترهای before یا after مجاز است.", 400);
    }

    const baseWhere = and(
      eq(conversationMessages.conversationId, access.conversationId),
      isNull(conversationMessages.deletedAt),
    );

    if (after != null) {
      const rows = await this.db.instance
        .select(MESSAGE_SELECT)
        .from(conversationMessages)
        .where(and(baseWhere, gt(conversationMessages.id, after)))
        .orderBy(asc(conversationMessages.id))
        .limit(limit);

      const data = rows.map(normalizeMessageRow);
      return {
        data,
        cursor: this.buildCursor(data, "after"),
      };
    }

    const rows = await this.db.instance
      .select(MESSAGE_SELECT)
      .from(conversationMessages)
      .where(before != null ? and(baseWhere, lt(conversationMessages.id, before)) : baseWhere)
      .orderBy(desc(conversationMessages.id))
      .limit(limit);

    const ordered = rows.reverse().map(normalizeMessageRow);

    return {
      data: ordered,
      cursor: this.buildCursor(ordered, before != null ? "before" : "initial"),
    };
  }

  async sendMessage(userId: number, publicId: string, data: SendMessageSchemaType, role?: string) {
    const access = await this.requireMembership(userId, publicId);

    if (access.kind === "BROADCAST" && !isAdminRole(role)) {
      throw new AppError("فقط مدیران می‌توانند در این کانال پیام ارسال کنند.", 403);
    }

    if (data.clientMessageId) {
      const existing = await this.findByClientMessageId(access.conversationId, userId, data.clientMessageId);
      if (existing) return existing;
    }

    if (data.kind === "ATTACHMENT" && data.metadata) {
      const meta = parseAttachmentMetadata(data.metadata);
      const rawPath = meta?.filePath ?? meta?.url ?? meta?.path;
      if (typeof rawPath === "string" && INVALID_ATTACHMENT_PATH.test(rawPath.trim())) {
        throw new AppError("پیوست باید از طریق آپلود فایل ارسال شود.", 400);
      }
    }

    if (data.replyToId != null) {
      await this.assertReplyTarget(access.conversationId, data.replyToId);
    }

    const preview = buildMessagePreview(data.kind, data.body ?? null, data.metadata);

    const message = await this.db.instance.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(conversationMessages)
        .values({
          conversationId: access.conversationId,
          senderUserId: userId,
          kind: data.kind,
          body: data.body ?? null,
          metadata: data.metadata ?? null,
          replyToId: data.replyToId ?? null,
          clientMessageId: data.clientMessageId ?? null,
        })
        .$returningId();

      await tx
        .update(conversations)
        .set({
          lastMessageId: inserted.id,
          lastMessageAt: sql`NOW(3)`,
          lastMessagePreview: preview,
          messageCount: sql`${conversations.messageCount} + 1`,
          updatedAt: sql`NOW(3)`,
        })
        .where(eq(conversations.id, access.conversationId));

      const otherMembers = await tx
        .select({ userId: conversationMembers.userId })
        .from(conversationMembers)
        .where(
          and(
            eq(conversationMembers.conversationId, access.conversationId),
            ne(conversationMembers.userId, userId),
            isNull(conversationMembers.leftAt),
          ),
        );

      const viewingUserIds = otherMembers
        .filter((member) => isUserViewingConversation(member.userId, access.publicId))
        .map((member) => member.userId);
      const awayUserIds = otherMembers
        .filter((member) => !isUserViewingConversation(member.userId, access.publicId))
        .map((member) => member.userId);

      if (awayUserIds.length > 0) {
        await tx
          .update(conversationMembers)
          .set({
            unreadCount: sql`${conversationMembers.unreadCount} + 1`,
            isHidden: false,
            hiddenAt: null,
            updatedAt: sql`NOW(3)`,
          })
          .where(
            and(
              eq(conversationMembers.conversationId, access.conversationId),
              inArray(conversationMembers.userId, awayUserIds),
            ),
          );
      }

      if (viewingUserIds.length > 0) {
        await tx
          .update(conversationMembers)
          .set({
            unreadCount: 0,
            lastReadMessageId: inserted.id,
            lastReadAt: sql`NOW(3)`,
            isHidden: false,
            hiddenAt: null,
            updatedAt: sql`NOW(3)`,
          })
          .where(
            and(
              eq(conversationMembers.conversationId, access.conversationId),
              inArray(conversationMembers.userId, viewingUserIds),
            ),
          );
      }

      await tx
        .update(conversationMembers)
        .set({
          unreadCount: 0,
          lastReadMessageId: inserted.id,
          lastReadAt: sql`NOW(3)`,
          updatedAt: sql`NOW(3)`,
        })
        .where(
          and(eq(conversationMembers.conversationId, access.conversationId), eq(conversationMembers.userId, userId)),
        );

      const [row] = await tx
        .select(MESSAGE_SELECT)
        .from(conversationMessages)
        .where(eq(conversationMessages.id, inserted.id))
        .limit(1);

      if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);
      return row;
    });

    const normalized = normalizeMessageRow(message);
    await this.broadcastMessage(access, normalized, userId);
    return normalized;
  }

  async sendAttachment(
    userId: number,
    publicId: string,
    file: { path: string; originalName: string; mimeType: string; size: number },
    data: { body?: string; replyToId?: number; clientMessageId?: string },
    role?: string,
  ) {
    const filePath = toWebPublicPath(file.path);
    if (!filePath || INVALID_ATTACHMENT_PATH.test(filePath)) {
      throw new AppError("مسیر فایل پیوست نامعتبر است.", 400);
    }

    return this.sendMessage(
      userId,
      publicId,
      {
        kind: "ATTACHMENT",
        body: data.body,
        replyToId: data.replyToId,
        clientMessageId: data.clientMessageId,
        metadata: {
          filePath,
          fileName: file.originalName,
          mimeType: file.mimeType.startsWith("image/")
            ? "image/webp"
            : file.mimeType,
          size: file.size,
        },
      },
      role,
    );
  }

  async markRead(userId: number, publicId: string, data: MarkReadSchemaType) {
    const access = await this.requireMembership(userId, publicId);

    const [message] = await this.db.instance
      .select({ id: conversationMessages.id })
      .from(conversationMessages)
      .where(
        and(
          eq(conversationMessages.id, data.lastReadMessageId),
          eq(conversationMessages.conversationId, access.conversationId),
          isNull(conversationMessages.deletedAt),
        ),
      )
      .limit(1);

    if (!message) throw new AppError("پیام برای علامت‌گذاری خوانده‌شده یافت نشد.", 404);

    const unread = await this.countUnreadForMember(
      this.db.instance,
      access.conversationId,
      userId,
      data.lastReadMessageId,
    );

    await this.db.instance
      .update(conversationMembers)
      .set({
        lastReadMessageId: data.lastReadMessageId,
        lastReadAt: sql`NOW(3)`,
        unreadCount: unread,
        updatedAt: sql`NOW(3)`,
      })
      .where(
        and(eq(conversationMembers.conversationId, access.conversationId), eq(conversationMembers.userId, userId)),
      );

    this.gateway.emitToUser(String(userId), CONVERSATION_WS_EVENTS.READ, {
      publicId: access.publicId,
      lastReadMessageId: data.lastReadMessageId,
      unreadCount: unread,
    });

    return { publicId: access.publicId, lastReadMessageId: data.lastReadMessageId, unreadCount: unread };
  }

  async deleteMessage(userId: number, publicId: string, messageId: number, role?: string) {
    const access = await this.requireMembership(userId, publicId);

    const [message] = await this.db.instance
      .select({
        id: conversationMessages.id,
        senderUserId: conversationMessages.senderUserId,
        deletedAt: conversationMessages.deletedAt,
      })
      .from(conversationMessages)
      .where(
        and(
          eq(conversationMessages.id, messageId),
          eq(conversationMessages.conversationId, access.conversationId),
        ),
      )
      .limit(1);

    if (!message || message.deletedAt) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    // Admins can moderate (delete) any message in the official broadcast channel;
    // otherwise only the original sender may delete their own message.
    const canModerate = access.kind === "BROADCAST" && isAdminRole(role);
    if (!canModerate && message.senderUserId !== userId) {
      throw new AppError("فقط فرستنده می‌تواند پیام را حذف کند.", 403);
    }

    await this.db.instance.transaction(async (tx) => {
      await tx
        .update(conversationMessages)
        .set({ deletedAt: sql`NOW(3)` })
        .where(eq(conversationMessages.id, messageId));

      const [conversation] = await tx
        .select({ lastMessageId: conversations.lastMessageId })
        .from(conversations)
        .where(eq(conversations.id, access.conversationId))
        .limit(1);

      if (conversation?.lastMessageId === messageId) {
        const [previous] = await tx
          .select({
            id: conversationMessages.id,
            createdAt: conversationMessages.createdAt,
            kind: conversationMessages.kind,
            body: conversationMessages.body,
            metadata: conversationMessages.metadata,
          })
          .from(conversationMessages)
          .where(
            and(
              eq(conversationMessages.conversationId, access.conversationId),
              isNull(conversationMessages.deletedAt),
            ),
          )
          .orderBy(desc(conversationMessages.id))
          .limit(1);

        await tx
          .update(conversations)
          .set({
            lastMessageId: previous?.id ?? null,
            lastMessageAt: previous?.createdAt ?? null,
            lastMessagePreview: previous
              ? buildMessagePreview(previous.kind, previous.body, previous.metadata as Record<string, unknown> | null)
              : null,
            updatedAt: sql`NOW(3)`,
          })
          .where(eq(conversations.id, access.conversationId));
      }

      await this.recalculateUnreadForConversation(tx, access.conversationId);
    });

    await this.broadcastUnreadAfterDelete(access.publicId, access.conversationId);

    return { id: messageId, deleted: true };
  }

  async pushUnreadCount(userId: number) {
    const [{ total }] = await this.db.instance
      .select({ total: sql<number>`COALESCE(SUM(${conversationMembers.unreadCount}), 0)` })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.userId, userId),
          eq(conversationMembers.isHidden, false),
          isNull(conversationMembers.leftAt),
        ),
      );

    const unread = Number(total) || 0;
    this.gateway.emitToUser(String(userId), CONVERSATION_WS_EVENTS.UNREAD_COUNT, { unread });
    return { unread };
  }

  private async countUnreadForMember(
    db: DbOrTx,
    conversationId: number,
    userId: number,
    lastReadMessageId: number | null,
  ) {
    const [{ unread }] = await db
      .select({ unread: count() })
      .from(conversationMessages)
      .where(
        and(
          eq(conversationMessages.conversationId, conversationId),
          ne(conversationMessages.senderUserId, userId),
          isNull(conversationMessages.deletedAt),
          lastReadMessageId != null ? gt(conversationMessages.id, lastReadMessageId) : undefined,
        ),
      );

    return unread;
  }

  private async recalculateUnreadForConversation(db: DbOrTx, conversationId: number) {
    await db.execute(sql`
      UPDATE conversation_members cm
      SET
        unread_count = (
          SELECT COUNT(*)
          FROM conversation_messages m
          WHERE m.conversation_id = cm.conversation_id
            AND m.deleted_at IS NULL
            AND m.sender_user_id != cm.user_id
            AND (cm.last_read_message_id IS NULL OR m.id > cm.last_read_message_id)
        ),
        last_read_message_id = CASE
          WHEN cm.last_read_message_id IS NOT NULL AND NOT EXISTS (
            SELECT 1
            FROM conversation_messages m
            WHERE m.id = cm.last_read_message_id
              AND m.deleted_at IS NULL
          ) THEN (
            SELECT MAX(m.id)
            FROM conversation_messages m
            WHERE m.conversation_id = cm.conversation_id
              AND m.deleted_at IS NULL
              AND m.id < cm.last_read_message_id
          )
          ELSE cm.last_read_message_id
        END,
        updated_at = NOW(3)
      WHERE cm.conversation_id = ${conversationId}
        AND cm.left_at IS NULL
    `);
  }

  private async broadcastUnreadAfterDelete(publicId: string, conversationId: number) {
    const members = await this.db.instance
      .select({
        userId: conversationMembers.userId,
        unreadCount: conversationMembers.unreadCount,
        lastReadMessageId: conversationMembers.lastReadMessageId,
      })
      .from(conversationMembers)
      .where(and(eq(conversationMembers.conversationId, conversationId), isNull(conversationMembers.leftAt)));

    await Promise.all(
      members.map(async (member) => {
        this.gateway.emitToUser(String(member.userId), CONVERSATION_WS_EVENTS.READ, {
          publicId,
          lastReadMessageId: member.lastReadMessageId,
          unreadCount: member.unreadCount,
        });
        await this.pushUnreadCount(member.userId);
      }),
    );
  }

  private buildCursor(rows: { id: number }[], mode: "before" | "after" | "initial") {
    if (rows.length === 0) {
      return { oldestId: null, newestId: null, hasMoreBefore: false, hasMoreAfter: false };
    }

    const oldestId = rows[0]!.id;
    const newestId = rows[rows.length - 1]!.id;

    return {
      oldestId,
      newestId,
      hasMoreBefore: mode !== "after",
      hasMoreAfter: mode === "after",
    };
  }

  private async findByClientMessageId(conversationId: number, userId: number, clientMessageId: string) {
    const [row] = await this.db.instance
      .select(MESSAGE_SELECT)
      .from(conversationMessages)
      .where(
        and(
          eq(conversationMessages.conversationId, conversationId),
          eq(conversationMessages.senderUserId, userId),
          eq(conversationMessages.clientMessageId, clientMessageId),
          isNull(conversationMessages.deletedAt),
        ),
      )
      .limit(1);

    return row ? normalizeMessageRow(row) : null;
  }

  private async assertReplyTarget(conversationId: number, replyToId: number) {
    const [row] = await this.db.instance
      .select({ id: conversationMessages.id })
      .from(conversationMessages)
      .where(
        and(
          eq(conversationMessages.id, replyToId),
          eq(conversationMessages.conversationId, conversationId),
          isNull(conversationMessages.deletedAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError("پیام مورد نظر برای پاسخ یافت نشد.", 404);
  }

  private async requireMembership(userId: number, publicId: string): Promise<ConversationAccess> {
    const select = () =>
      this.db.instance
        .select({
          conversationId: conversations.id,
          publicId: conversations.publicId,
          kind: conversations.kind,
          leftAt: conversationMembers.leftAt,
          isHidden: conversationMembers.isHidden,
        })
        .from(conversations)
        .innerJoin(conversationMembers, eq(conversationMembers.conversationId, conversations.id))
        .where(
          and(eq(conversations.publicId, publicId), eq(conversationMembers.userId, userId), eq(conversations.isActive, true)),
        )
        .limit(1);

    let [row] = await select();

    // Auto-subscribe / rejoin on first access to the official channel (deep links, etc.).
    if ((!row || row.leftAt) && publicId === OFFICIAL_CHANNEL.publicId) {
      await ensureOfficialMembership(this.db.instance, userId);
      [row] = await select();
    }

    if (!row || row.leftAt) throw new AppError(...ErrorDefinitions.Resource.NotFound);

    if (row.isHidden) {
      await this.db.instance
        .update(conversationMembers)
        .set({ isHidden: false, hiddenAt: null, updatedAt: sql`NOW(3)` })
        .where(and(eq(conversationMembers.conversationId, row.conversationId), eq(conversationMembers.userId, userId)));
    }

    return { conversationId: row.conversationId, publicId: row.publicId, kind: row.kind };
  }

  private async broadcastMessage(
    access: ConversationAccess,
    message: (typeof MESSAGE_SELECT extends infer _T ? Record<string, unknown> : never),
    senderUserId: number,
  ) {
    const recipients = await this.db.instance
      .select({ userId: conversationMembers.userId })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.conversationId, access.conversationId),
          ne(conversationMembers.userId, senderUserId),
          isNull(conversationMembers.leftAt),
        ),
      );

    const payload = { publicId: access.publicId, message };

    await Promise.all(
      recipients.map(async (member) => {
        this.gateway.emitToUser(String(member.userId), CONVERSATION_WS_EVENTS.MESSAGE, payload);
        if (!isUserViewingConversation(member.userId, access.publicId)) {
          await this.pushUnreadCount(member.userId);
        }
      }),
    );
  }
}

export const conversationMessageServiceInstance = new ConversationMessageService(dbServiceInstance, webSocketGatewayInstance);
