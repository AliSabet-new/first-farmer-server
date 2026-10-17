import { randomUUID } from "crypto";
import { and, eq, isNull, or, sql } from "drizzle-orm";

import { conversationMembers, conversations, users, wallets } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { conversationMessageServiceInstance } from "@modules/conversation/conversation-message.service";

/** Reserved account for the personal support chat. A real profile can be attached to this user later. */
export const SUPPORT_CHAT_USER = {
  phone: "09900000000",
  username: "support",
  firstName: "پشتیبانی",
  lastName: "اول‌کشاورز",
  avatar: "public/support/support.png",
} as const;

export async function ensureSupportUser(db: DbOrTx): Promise<number> {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        or(eq(users.username, SUPPORT_CHAT_USER.username), eq(users.phone, SUPPORT_CHAT_USER.phone)),
      ),
    )
    .limit(1);
  if (existing) {
    await db
      .update(users)
      .set({ avatar: SUPPORT_CHAT_USER.avatar, updatedAt: sql`NOW(3)` })
      .where(eq(users.id, existing.id));
    return existing.id;
  }

  const [created] = await db
    .insert(users)
    .values({
      phone: SUPPORT_CHAT_USER.phone,
      username: SUPPORT_CHAT_USER.username,
      firstName: SUPPORT_CHAT_USER.firstName,
      lastName: SUPPORT_CHAT_USER.lastName,
      avatar: SUPPORT_CHAT_USER.avatar,
      role: "CUSTOMER",
      status: "ACTIVE",
      isBanned: true,
      banReason: "حساب سیستمی پشتیبانی",
    })
    .$returningId();

  if (!created?.id) throw new Error("Failed to create support chat user");
  await db.insert(wallets).values({ userId: created.id });
  return created.id;
}

async function ensureSupportConversation(db: DbOrTx, supportUserId: number, targetUserId: number) {
  const [existing] = await db
    .select({ id: conversations.id, publicId: conversations.publicId })
    .from(conversations)
    .innerJoin(conversationMembers, eq(conversationMembers.conversationId, conversations.id))
    .where(
      and(
        eq(conversations.kind, "SUPPORT"),
        eq(conversations.isActive, true),
        eq(conversationMembers.userId, targetUserId),
        isNull(conversationMembers.leftAt),
      ),
    )
    .limit(1);

  if (existing) return existing;

  const publicId = randomUUID();
  const [inserted] = await db
    .insert(conversations)
    .values({
      publicId,
      kind: "SUPPORT",
      title: "پشتیبانی",
      contextType: "NONE",
      createdByUserId: supportUserId,
      memberCount: 2,
      isActive: true,
    })
    .$returningId();

  await db.insert(conversationMembers).values([
    { conversationId: inserted.id, userId: supportUserId, role: "OWNER" },
    { conversationId: inserted.id, userId: targetUserId, role: "MEMBER", isPinned: true },
  ]);

  return { id: inserted.id, publicId };
}

/** Post a message into the user's personal support chat. Does not send SMS. */
export async function sendSupportChatMessage(db: DbOrTx, targetUserId: number, body: string) {
  const supportUserId = await ensureSupportUser(db);
  const conversation = await ensureSupportConversation(db, supportUserId, targetUserId);

  await db
    .update(conversationMembers)
    .set({ leftAt: null, isHidden: false, hiddenAt: null, isPinned: true, updatedAt: sql`NOW(3)` })
    .where(
      and(eq(conversationMembers.conversationId, conversation.id), eq(conversationMembers.userId, targetUserId)),
    );

  await conversationMessageServiceInstance.sendMessage(supportUserId, conversation.publicId, {
    kind: "TEXT",
    body,
  });
}
