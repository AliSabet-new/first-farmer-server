import { and, eq, sql } from "drizzle-orm";

import { conversationMembers, conversations } from "@/config/schema/tables";
import type { DbOrTx } from "@/common/types/db.types";

/**
 * The single, platform-wide public broadcast channel ("اول کشاورز").
 * Only admins can post; every user is auto-joined and cannot leave/delete it.
 * publicId is a fixed 36-char UUID so it can be referenced deterministically.
 */
export const OFFICIAL_CHANNEL = {
  publicId: "00000000-0000-4000-8000-00000000a7a1",
  title: "اول کشاورز",
  avatarPath: null as string | null,
} as const;

export const isAdminRole = (role?: string | null): boolean =>
  role === "ADMIN" || role === "SUPER_ADMIN";

/** Create the official channel if it doesn't exist yet; returns its id. */
export async function ensureOfficialChannel(db: DbOrTx): Promise<number> {
  const [existing] = await db
    .select({ id: conversations.id, isActive: conversations.isActive })
    .from(conversations)
    .where(eq(conversations.publicId, OFFICIAL_CHANNEL.publicId))
    .limit(1);

  if (existing) {
    if (!existing.isActive) {
      await db
        .update(conversations)
        .set({ isActive: true, title: OFFICIAL_CHANNEL.title, updatedAt: sql`NOW(3)` })
        .where(eq(conversations.id, existing.id));
    }
    return existing.id;
  }

  await db.insert(conversations).values({
    publicId: OFFICIAL_CHANNEL.publicId,
    kind: "BROADCAST",
    title: OFFICIAL_CHANNEL.title,
    avatarPath: OFFICIAL_CHANNEL.avatarPath,
    contextType: "NONE",
    memberCount: 0,
    isActive: true,
  });

  const [created] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.publicId, OFFICIAL_CHANNEL.publicId))
    .limit(1);

  if (!created) throw new Error("Failed to create official channel");
  return created.id;
}

/** Ensure the user is a (pinned) member of the official channel. Idempotent. */
export async function ensureOfficialMembership(db: DbOrTx, userId: number): Promise<number> {
  const channelId = await ensureOfficialChannel(db);

  const [member] = await db
    .select({
      userId: conversationMembers.userId,
      isPinned: conversationMembers.isPinned,
      leftAt: conversationMembers.leftAt,
    })
    .from(conversationMembers)
    .where(and(eq(conversationMembers.conversationId, channelId), eq(conversationMembers.userId, userId)))
    .limit(1);

  if (!member) {
    await db
      .insert(conversationMembers)
      .values({ conversationId: channelId, userId, role: "MEMBER", isPinned: true })
      .onDuplicateKeyUpdate({ set: { isPinned: true, leftAt: null, updatedAt: sql`NOW(3)` } });

    await db
      .update(conversations)
      .set({ memberCount: sql`${conversations.memberCount} + 1` })
      .where(eq(conversations.id, channelId));

    return channelId;
  }

  // Rejoin + keep pinned even for older / left memberships.
  if (!member.isPinned || member.leftAt != null) {
    await db
      .update(conversationMembers)
      .set({ isPinned: true, leftAt: null, updatedAt: sql`NOW(3)` })
      .where(and(eq(conversationMembers.conversationId, channelId), eq(conversationMembers.userId, userId)));
  }

  return channelId;
}
