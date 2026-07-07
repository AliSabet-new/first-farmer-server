import { and, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { conversationMembers, conversationMessages, conversations, users } from "@/config/schema/tables";
import { OFFICIAL_CHANNEL } from "@modules/conversation/official-channel";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: { conversations, conversationMembers, conversationMessages, users },
  mode: "default",
});

const WELCOME_BODY =
  "به کانال رسمی اول کشاورز خوش آمدید. اطلاعیه‌ها و اخبار مهم پلتفرم از اینجا اعلام می‌شود.";

async function seedOfficialChannel() {
  // 1) Ensure the channel exists.
  let [channel] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.publicId, OFFICIAL_CHANNEL.publicId))
    .limit(1);

  if (!channel) {
    await db.insert(conversations).values({
      publicId: OFFICIAL_CHANNEL.publicId,
      kind: "BROADCAST",
      title: OFFICIAL_CHANNEL.title,
      avatarPath: OFFICIAL_CHANNEL.avatarPath,
      contextType: "NONE",
      memberCount: 0,
      isActive: true,
    });
    [channel] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.publicId, OFFICIAL_CHANNEL.publicId))
      .limit(1);
    console.log("Created official channel.");
  } else {
    // Normalize title/avatar in case the constant changed.
    await db
      .update(conversations)
      .set({ title: OFFICIAL_CHANNEL.title, avatarPath: OFFICIAL_CHANNEL.avatarPath })
      .where(eq(conversations.publicId, OFFICIAL_CHANNEL.publicId));
    console.log("Official channel already exists (normalized).");
  }

  const channelId = channel!.id;

  // 2) Find an admin to own the channel and author the welcome message.
  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.role, ["ADMIN", "SUPER_ADMIN"]))
    .orderBy(users.id)
    .limit(1);

  if (!admin) {
    console.warn("No admin user found — channel created without an owner/welcome message.");
    return;
  }

  // 3) Ensure the admin is an OWNER member (can post to the channel).
  const [ownerMember] = await db
    .select({ userId: conversationMembers.userId })
    .from(conversationMembers)
    .where(and(eq(conversationMembers.conversationId, channelId), eq(conversationMembers.userId, admin.id)))
    .limit(1);

  if (!ownerMember) {
    await db
      .insert(conversationMembers)
      .values({ conversationId: channelId, userId: admin.id, role: "OWNER", isPinned: true })
      .onDuplicateKeyUpdate({ set: { role: "OWNER" } });
    await db
      .update(conversations)
      .set({ memberCount: sql`${conversations.memberCount} + 1` })
      .where(eq(conversations.id, channelId));
  } else {
    await db
      .update(conversationMembers)
      .set({ role: "OWNER" })
      .where(and(eq(conversationMembers.conversationId, channelId), eq(conversationMembers.userId, admin.id)));
  }

  // 4) Post the welcome message once.
  const [existingMessage] = await db
    .select({ id: conversationMessages.id })
    .from(conversationMessages)
    .where(eq(conversationMessages.conversationId, channelId))
    .limit(1);

  if (!existingMessage) {
    const now = new Date();
    const result = await db.insert(conversationMessages).values({
      conversationId: channelId,
      senderUserId: admin.id,
      kind: "TEXT",
      body: WELCOME_BODY,
      createdAt: now,
    });
    const messageId = Number((result as unknown as { insertId: number }).insertId);

    await db
      .update(conversations)
      .set({
        lastMessageId: messageId,
        lastMessageAt: now,
        lastMessagePreview: WELCOME_BODY.slice(0, 255),
        messageCount: sql`${conversations.messageCount} + 1`,
      })
      .where(eq(conversations.id, channelId));

    console.log("Posted welcome message to official channel.");
  } else {
    console.log("Official channel already has messages — skipping welcome message.");
  }
}

seedOfficialChannel()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding official channel failed:", error);
    await pool.end();
    process.exit(1);
  });
