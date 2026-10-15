import { and, count, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import { classifiedListings, conversationMembers, conversations, ownerProductRegistrations, users } from "@/config";
import { ErrorDefinitions } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { type WebSocketGateway, webSocketGatewayInstance } from "@/gateway";

import {
  CONVERSATION_DETAIL_SELECT,
  CONVERSATION_WS_EVENTS,
  INBOX_ROW_SELECT,
  MEMBER_STATE_SELECT,
  USER_PEER_SELECT,
} from "@modules/conversation/conversation.constants";
import type {
  CreateContextConversationSchemaType,
  CreateDirectConversationSchemaType,
  InboxQuerySchemaType,
  UpdatePreferencesSchemaType,
} from "@modules/conversation/conversation.dto";
import {
  clearSocketConversationViewing,
  setConversationViewing,
} from "@modules/conversation/conversation-presence";
import { assertNotSelf, generateConversationPublicId } from "@modules/conversation/conversation.utils";
import { OFFICIAL_CHANNEL, ensureOfficialMembership } from "@modules/conversation/official-channel";
import {
  conversationMessageServiceInstance,
  type ConversationMessageService,
} from "@modules/conversation/conversation-message.service";

type PeerMap = Map<number, { id: number; firstName: string | null; lastName: string | null; avatar: string }>;
type ContextMap = Map<string, { id: number; title: string }>;

export class ConversationService {
  constructor(
    private readonly db: DBService,
    private readonly messages: ConversationMessageService,
    private readonly gateway: WebSocketGateway,
  ) {}

  async listInbox(userId: number, query: InboxQuerySchemaType) {
    // Make sure the official channel exists and the user is subscribed to it.
    await ensureOfficialMembership(this.db.instance, userId);
    return this.fetchInbox(userId, query);
  }

  getUnreadCount(userId: number) {
    return this.messages.pushUnreadCount(userId);
  }

  async getMine(userId: number, publicId: string) {
    if (publicId === OFFICIAL_CHANNEL.publicId) {
      await ensureOfficialMembership(this.db.instance, userId);
    }
    const row = await this.requireConversationRow(userId, publicId);
    const [members, memberState] = await Promise.all([
      this.fetchMembers(row.conversationId, userId),
      this.fetchMemberState(row.conversationId, userId),
    ]);

    const context =
      row.contextType !== "NONE" && row.contextId != null ? await this.fetchContextSummary(row.contextType, row.contextId) : null;

    return {
      ...row,
      ...memberState,
      members,
      context,
    };
  }

  async findOrCreateDirect(userId: number, data: CreateDirectConversationSchemaType) {
    assertNotSelf(userId, data.targetUserId);
    await this.assertActiveUser(data.targetUserId);

    const existing = await this.findExistingDirect(userId, data.targetUserId);
    if (existing) {
      await this.unhideMembership(existing.conversationId, userId);
      return this.getMine(userId, existing.publicId);
    }

    const publicId = generateConversationPublicId();

    await this.db.instance.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(conversations)
        .values({
          publicId,
          kind: "DIRECT",
          contextType: "NONE",
          createdByUserId: userId,
          memberCount: 2,
        })
        .$returningId();

      await tx.insert(conversationMembers).values([
        { conversationId: inserted.id, userId, role: "OWNER" },
        { conversationId: inserted.id, userId: data.targetUserId, role: "MEMBER" },
      ]);
    });

    return this.getMine(userId, publicId);
  }

  async findOrCreateContext(userId: number, data: CreateContextConversationSchemaType) {
    assertNotSelf(userId, data.targetUserId);
    await this.assertActiveUser(data.targetUserId);

    const listing = await this.assertListingContext(data.contextType, data.contextId);
    if (listing.ownerUserId !== data.targetUserId) {
      throw new AppError("کاربر هدف مالک این آگهی نیست.", 400);
    }

    const existing = await this.findExistingContext(userId, data.targetUserId, data.contextType, data.contextId);
    if (existing) {
      await this.unhideMembership(existing.conversationId, userId);
      return this.getMine(userId, existing.publicId);
    }

    const publicId = generateConversationPublicId();

    await this.db.instance.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(conversations)
        .values({
          publicId,
          kind: "LISTING",
          title: listing.title,
          contextType: data.contextType,
          contextId: data.contextId,
          createdByUserId: userId,
          memberCount: 2,
        })
        .$returningId();

      await tx.insert(conversationMembers).values([
        { conversationId: inserted.id, userId, role: "MEMBER" },
        { conversationId: inserted.id, userId: data.targetUserId, role: "OWNER" },
      ]);
    });

    return this.getMine(userId, publicId);
  }

  async findOrCreateSupplyConversation(
    actorUserId: number,
    buyerUserId: number,
    ownerUserId: number,
    contextType: "PRODUCT_SUPPLY" | "INPUTS_SUPPLY" | "EQUIPMENT_SUPPLY" | "SERVICE_REQUEST",
    orderId: number,
    title: string,
  ) {
    assertNotSelf(buyerUserId, ownerUserId);
    if (actorUserId !== buyerUserId && actorUserId !== ownerUserId) {
      throw new AppError(...ErrorDefinitions.Http.Forbidden);
    }
    await this.assertActiveUser(actorUserId === buyerUserId ? ownerUserId : buyerUserId);

    const existing = await this.findExistingContext(buyerUserId, ownerUserId, contextType, orderId);
    if (existing) {
      await this.unhideMembership(existing.conversationId, actorUserId);
      return this.getMine(actorUserId, existing.publicId);
    }

    const publicId = generateConversationPublicId();
    await this.db.instance.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(conversations)
        .values({
          publicId,
          kind: "LISTING",
          title,
          contextType,
          contextId: orderId,
          createdByUserId: actorUserId,
          memberCount: 2,
        })
        .$returningId();

      await tx.insert(conversationMembers).values([
        { conversationId: inserted.id, userId: buyerUserId, role: "MEMBER" },
        { conversationId: inserted.id, userId: ownerUserId, role: "OWNER" },
      ]);
    });

    return this.getMine(actorUserId, publicId);
  }

  async findOrCreateServiceConversation(
    actorUserId: number,
    requesterUserId: number,
    providerUserId: number,
    requestId: number,
    title: string,
  ) {
    return this.findOrCreateSupplyConversation(
      actorUserId,
      requesterUserId,
      providerUserId,
      "SERVICE_REQUEST",
      requestId,
      title,
    );
  }

  async findSupplyConversationPublicIds(
    contextType:
      | "PRODUCT_SUPPLY"
      | "INPUTS_SUPPLY"
      | "EQUIPMENT_SUPPLY"
      | "SERVICE_REQUEST",
    orderIds: number[],
  ) {
    const map = new Map<number, string>();
    if (orderIds.length === 0) return map;

    const rows = await this.db.instance
      .select({ contextId: conversations.contextId, publicId: conversations.publicId })
      .from(conversations)
      .where(
        and(
          eq(conversations.kind, "LISTING"),
          eq(conversations.contextType, contextType),
          inArray(conversations.contextId, orderIds),
          eq(conversations.isActive, true),
        ),
      );

    for (const row of rows) {
      if (row.contextId != null) map.set(row.contextId, row.publicId);
    }
    return map;
  }

  async hideConversation(userId: number, publicId: string) {
    const access = await this.requireConversationRow(userId, publicId);

    if (access.kind === "BROADCAST") {
      throw new AppError("امکان حذف کانال رسمی وجود ندارد.", 403);
    }

    await this.db.instance
      .update(conversationMembers)
      .set({ isHidden: true, hiddenAt: sql`NOW(3)`, updatedAt: sql`NOW(3)` })
      .where(and(eq(conversationMembers.conversationId, access.conversationId), eq(conversationMembers.userId, userId)));

    await this.messages.pushUnreadCount(userId);
    return { publicId, hidden: true };
  }

  async updatePreferences(userId: number, publicId: string, data: UpdatePreferencesSchemaType) {
    const access = await this.requireConversationRow(userId, publicId);

    const patch: Partial<typeof conversationMembers.$inferInsert> = { updatedAt: new Date() };
    if (data.isPinned !== undefined) {
      // Official channel must stay pinned at the top of every inbox.
      if (access.kind === "BROADCAST" && data.isPinned === false) {
        throw new AppError("امکان برداشتن پین کانال رسمی وجود ندارد.", 403);
      }
      patch.isPinned = data.isPinned;
    }
    if (data.notificationLevel !== undefined) patch.notificationLevel = data.notificationLevel;
    if (data.mutedUntil !== undefined) patch.mutedUntil = data.mutedUntil;

    await this.db.instance
      .update(conversationMembers)
      .set(patch)
      .where(and(eq(conversationMembers.conversationId, access.conversationId), eq(conversationMembers.userId, userId)));

    return this.getMine(userId, publicId);
  }

  registerSocketHandlers() {
    const io = this.gateway.server();

    io.on("connection", (socket) => {
      const userId = Number(socket.data.userId);
      if (!userId) return;

      this.messages.pushUnreadCount(userId).then((data) => {
        socket.emit(CONVERSATION_WS_EVENTS.UNREAD_COUNT, data);
      });

      socket.on(CONVERSATION_WS_EVENTS.UNREAD_COUNT, async () => {
        try {
          await this.messages.pushUnreadCount(userId);
        } catch {
          socket.emit(CONVERSATION_WS_EVENTS.ERROR, { message: "خطا در دریافت تعداد خوانده‌نشده." });
        }
      });

      socket.on(CONVERSATION_WS_EVENTS.TYPING, async (payload: { publicId?: unknown; isTyping?: unknown }) => {
        try {
          const publicId = typeof payload?.publicId === "string" ? payload.publicId : null;
          if (!publicId) return;
          await this.relayTyping(userId, publicId, Boolean(payload?.isTyping));
        } catch {
          // Typing is best-effort; ignore relay failures.
        }
      });

      socket.on(CONVERSATION_WS_EVENTS.VIEWING, async (payload: { publicId?: unknown; viewing?: unknown }) => {
        try {
          const publicId = typeof payload?.publicId === "string" ? payload.publicId : null;
          if (!publicId) {
            setConversationViewing(socket.id, userId, null);
            return;
          }
          if (payload?.viewing === false) {
            setConversationViewing(socket.id, userId, null);
            return;
          }
          await this.requireConversationRow(userId, publicId);
          setConversationViewing(socket.id, userId, publicId);
        } catch {
          setConversationViewing(socket.id, userId, null);
        }
      });

      socket.on("disconnect", () => {
        clearSocketConversationViewing(socket.id);
      });
    });
  }

  private async relayTyping(userId: number, publicId: string, isTyping: boolean) {
    const access = await this.requireConversationRow(userId, publicId);

    const recipients = await this.db.instance
      .select({ userId: conversationMembers.userId })
      .from(conversationMembers)
      .where(
        and(
          eq(conversationMembers.conversationId, access.conversationId),
          ne(conversationMembers.userId, userId),
          isNull(conversationMembers.leftAt),
        ),
      );

    const payload = { publicId, userId, isTyping };
    for (const recipient of recipients) {
      this.gateway.emitToUser(String(recipient.userId), CONVERSATION_WS_EVENTS.TYPING, payload);
    }
  }

  private async fetchInbox(userId: number, query: InboxQuerySchemaType) {
    const { page, limit } = query;
    const offset = page * limit;

    const memberWhere = and(
      eq(conversationMembers.userId, userId),
      eq(conversationMembers.isHidden, false),
      isNull(conversationMembers.leftAt),
      eq(conversations.isActive, true),
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(INBOX_ROW_SELECT)
        .from(conversationMembers)
        .innerJoin(conversations, eq(conversations.id, conversationMembers.conversationId))
        .where(memberWhere)
        .orderBy(
          // Official broadcast channel always wins, then any other pinned chats.
          desc(sql`(${conversations.kind} = 'BROADCAST')`),
          desc(conversationMembers.isPinned),
          desc(conversations.lastMessageAt),
          desc(conversations.id),
        )
        .limit(limit)
        .offset(offset),
      this.db.instance
        .select({ total: count() })
        .from(conversationMembers)
        .innerJoin(conversations, eq(conversations.id, conversationMembers.conversationId))
        .where(memberWhere),
    ]);

    // Resolve the "other party" for every 1:1 conversation (DIRECT + LISTING) so the
    // inbox shows the counterpart's name/avatar — otherwise all chats about one listing
    // render identically with the listing's title/avatar.
    const peerConversationIds = rows
      .filter(
        (row) =>
          (row.kind === "DIRECT" || row.kind === "LISTING" || row.kind === "SUPPORT") && row.memberCount === 2,
      )
      .map((row) => row.conversationId);

    const [peerMap, contextMap] = await Promise.all([
      this.fetchPeerMap(userId, peerConversationIds),
      this.fetchContextMap(rows),
    ]);

    const data = rows.map((row) => {
      const peer =
        row.kind === "DIRECT" || row.kind === "LISTING" || row.kind === "SUPPORT"
          ? (peerMap.get(row.conversationId) ?? null)
          : null;
      const context =
        row.contextType !== "NONE" && row.contextId != null
          ? (contextMap.get(`${row.contextType}:${row.contextId}`) ?? { id: row.contextId, title: row.title })
          : null;

      return { ...row, peer, context };
    });

    return {
      data,
      pagination: buildPagePagination(page, limit, total),
    };
  }

  private async fetchPeerMap(userId: number, conversationIds: number[]): Promise<PeerMap> {
    const map: PeerMap = new Map();
    if (conversationIds.length === 0) return map;

    const rows = await this.db.instance
      .select({
        conversationId: conversationMembers.conversationId,
        ...USER_PEER_SELECT,
      })
      .from(conversationMembers)
      .innerJoin(users, eq(users.id, conversationMembers.userId))
      .where(
        and(
          inArray(conversationMembers.conversationId, conversationIds),
          ne(conversationMembers.userId, userId),
          isNull(conversationMembers.leftAt),
        ),
      );

    for (const row of rows) {
      map.set(row.conversationId, {
        id: row.id,
        firstName: row.firstName,
        lastName: row.lastName,
        avatar: row.avatar,
      });
    }

    return map;
  }

  private async fetchContextMap(
    rows: { contextType: string; contextId: number | null; title: string | null }[],
  ): Promise<ContextMap> {
    const map: ContextMap = new Map();
    const classifiedIds: number[] = [];
    const ownerProductIds: number[] = [];

    for (const row of rows) {
      if (row.contextId == null || row.contextType === "NONE") continue;
      if (row.contextType === "CLASSIFIED") classifiedIds.push(row.contextId);
      if (row.contextType === "OWNER_PRODUCT") ownerProductIds.push(row.contextId);
      if (
        row.contextType === "PRODUCT_SUPPLY" ||
        row.contextType === "INPUTS_SUPPLY" ||
        row.contextType === "EQUIPMENT_SUPPLY" ||
        row.contextType === "SERVICE_REQUEST"
      ) {
        map.set(`${row.contextType}:${row.contextId}`, {
          id: row.contextId,
          title: row.title ?? (row.contextType === "SERVICE_REQUEST" ? "کار خدمات" : "سفارش تامین"),
        });
      }
    }

    const [classifiedRows, ownerRows] = await Promise.all([
      classifiedIds.length
        ? this.db.instance
            .select({ id: classifiedListings.id, title: classifiedListings.title })
            .from(classifiedListings)
            .where(inArray(classifiedListings.id, classifiedIds))
        : Promise.resolve([]),
      ownerProductIds.length
        ? this.db.instance
            .select({ id: ownerProductRegistrations.id, title: ownerProductRegistrations.title })
            .from(ownerProductRegistrations)
            .where(inArray(ownerProductRegistrations.id, ownerProductIds))
        : Promise.resolve([]),
    ]);

    for (const row of classifiedRows) map.set(`CLASSIFIED:${row.id}`, { id: row.id, title: row.title ?? "آگهی" });
    for (const row of ownerRows) map.set(`OWNER_PRODUCT:${row.id}`, { id: row.id, title: row.title ?? "محصول" });

    return map;
  }

  private async fetchMembers(conversationId: number, currentUserId: number) {
    return this.db.instance
      .select({
        ...USER_PEER_SELECT,
        role: conversationMembers.role,
        isSelf: sql<boolean>`${conversationMembers.userId} = ${currentUserId}`,
      })
      .from(conversationMembers)
      .innerJoin(users, eq(users.id, conversationMembers.userId))
      .where(and(eq(conversationMembers.conversationId, conversationId), isNull(conversationMembers.leftAt)));
  }

  private async fetchMemberState(conversationId: number, userId: number) {
    const [row] = await this.db.instance
      .select(MEMBER_STATE_SELECT)
      .from(conversationMembers)
      .where(and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, userId)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async requireConversationRow(userId: number, publicId: string) {
    if (publicId === OFFICIAL_CHANNEL.publicId) {
      await ensureOfficialMembership(this.db.instance, userId);
    }

    const [row] = await this.db.instance
      .select({
        conversationId: conversations.id,
        ...CONVERSATION_DETAIL_SELECT,
      })
      .from(conversations)
      .innerJoin(conversationMembers, eq(conversationMembers.conversationId, conversations.id))
      .where(
        and(
          eq(conversations.publicId, publicId),
          eq(conversationMembers.userId, userId),
          eq(conversations.isActive, true),
          isNull(conversationMembers.leftAt),
        ),
      )
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  private async assertActiveUser(targetUserId: number) {
    const [row] = await this.db.instance
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, targetUserId), eq(users.status, "ACTIVE"), isNull(users.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("کاربر یافت نشد.", 404);
  }

  private async assertListingContext(contextType: "CLASSIFIED" | "OWNER_PRODUCT", contextId: number) {
    if (contextType === "CLASSIFIED") {
      const [row] = await this.db.instance
        .select({
          id: classifiedListings.id,
          title: classifiedListings.title,
          ownerUserId: classifiedListings.userId,
        })
        .from(classifiedListings)
        .where(and(eq(classifiedListings.id, contextId), isNull(classifiedListings.deletedAt)))
        .limit(1);

      if (!row) throw new AppError("آگهی یافت نشد.", 404);
      return row;
    }

    const [row] = await this.db.instance
      .select({
        id: ownerProductRegistrations.id,
        title: ownerProductRegistrations.title,
        ownerUserId: ownerProductRegistrations.userId,
      })
      .from(ownerProductRegistrations)
      .where(and(eq(ownerProductRegistrations.id, contextId), isNull(ownerProductRegistrations.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("محصول یافت نشد.", 404);
    return row;
  }

  private async findExistingDirect(userId: number, targetUserId: number, tx: DbOrTx = this.db.instance) {
    const myConversationIds = tx
      .select({ id: conversationMembers.conversationId })
      .from(conversationMembers)
      .where(and(eq(conversationMembers.userId, userId), isNull(conversationMembers.leftAt)));

    const [row] = await tx
      .select({ conversationId: conversations.id, publicId: conversations.publicId })
      .from(conversations)
      .innerJoin(
        conversationMembers,
        and(
          eq(conversationMembers.conversationId, conversations.id),
          eq(conversationMembers.userId, targetUserId),
          isNull(conversationMembers.leftAt),
        ),
      )
      .where(
        and(
          eq(conversations.kind, "DIRECT"),
          eq(conversations.contextType, "NONE"),
          eq(conversations.isActive, true),
          inArray(conversations.id, myConversationIds),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  private async findExistingContext(
    userId: number,
    targetUserId: number,
    contextType: "CLASSIFIED" | "OWNER_PRODUCT" | "PRODUCT_SUPPLY" | "INPUTS_SUPPLY" | "EQUIPMENT_SUPPLY" | "SERVICE_REQUEST",
    contextId: number,
    tx: DbOrTx = this.db.instance,
  ) {
    const myConversationIds = tx
      .select({ id: conversationMembers.conversationId })
      .from(conversationMembers)
      .where(and(eq(conversationMembers.userId, userId), isNull(conversationMembers.leftAt)));

    const [row] = await tx
      .select({ conversationId: conversations.id, publicId: conversations.publicId })
      .from(conversations)
      .innerJoin(
        conversationMembers,
        and(
          eq(conversationMembers.conversationId, conversations.id),
          eq(conversationMembers.userId, targetUserId),
          isNull(conversationMembers.leftAt),
        ),
      )
      .where(
        and(
          eq(conversations.kind, "LISTING"),
          eq(conversations.contextType, contextType),
          eq(conversations.contextId, contextId),
          eq(conversations.isActive, true),
          inArray(conversations.id, myConversationIds),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  private async unhideMembership(conversationId: number, userId: number) {
    await this.db.instance
      .update(conversationMembers)
      .set({ isHidden: false, hiddenAt: null, updatedAt: sql`NOW(3)` })
      .where(and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, userId)));
  }

  private async fetchContextSummary(contextType: string, contextId: number) {
    if (contextType === "CLASSIFIED") {
      const [row] = await this.db.instance
        .select({ id: classifiedListings.id, title: classifiedListings.title })
        .from(classifiedListings)
        .where(eq(classifiedListings.id, contextId))
        .limit(1);
      return row ?? null;
    }

    if (contextType === "OWNER_PRODUCT") {
      const [row] = await this.db.instance
        .select({ id: ownerProductRegistrations.id, title: ownerProductRegistrations.title })
        .from(ownerProductRegistrations)
        .where(eq(ownerProductRegistrations.id, contextId))
        .limit(1);
      return row ?? null;
    }

    if (
      contextType === "PRODUCT_SUPPLY" ||
      contextType === "INPUTS_SUPPLY" ||
      contextType === "EQUIPMENT_SUPPLY"
    ) {
      return { id: contextId, title: "سفارش تامین" };
    }

    if (contextType === "SERVICE_REQUEST") {
      return { id: contextId, title: "کار خدمات" };
    }

    return null;
  }
}

export const conversationServiceInstance = new ConversationService(
  dbServiceInstance,
  conversationMessageServiceInstance,
  webSocketGatewayInstance,
);
