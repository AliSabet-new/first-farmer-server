import { and, isNull, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { notifications } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: { notifications },
  mode: "default",
});

const SAMPLE_TITLE_PREFIX = "[seed-public]";

const sampleNotifications = [
  {
    type: "SYSTEM" as const,
    title: `${SAMPLE_TITLE_PREFIX} به اولین کشاورز خوش آمدید`,
    message: "پلتفرم اولین کشاورز راه‌اندازی شد. از امکانات خرید، فروش و گفتگو استفاده کنید.",
    actionUrl: "/",
  },
  {
    type: "PROMOTION" as const,
    title: `${SAMPLE_TITLE_PREFIX} جشنواره ثبت آگهی رایگان`,
    message: "تا پایان هفته آگهی‌های خود را رایگان ثبت و نردبان کنید.",
    actionUrl: "/ads",
  },
];

async function clearPreviousSamples() {
  await db
    .delete(notifications)
    .where(and(isNull(notifications.userId), like(notifications.title, `${SAMPLE_TITLE_PREFIX}%`)));
}

async function seedPublicNotifications() {
  await clearPreviousSamples();

  const now = new Date();

  for (const [index, item] of sampleNotifications.entries()) {
    await db.insert(notifications).values({
      // NULL userId = public/broadcast notification (visible to everyone).
      userId: null,
      type: item.type,
      status: "UNREAD",
      title: item.title,
      message: item.message,
      actionUrl: item.actionUrl,
      createdAt: new Date(now.getTime() - index * 60_000),
      updatedAt: now,
    });
  }

  console.log(`Seeded ${sampleNotifications.length} public notification(s).`);
}

seedPublicNotifications()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding public notifications failed:", error);
    await pool.end();
    process.exit(1);
  });
