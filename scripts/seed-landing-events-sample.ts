import { eq, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { eventMedia, events } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: { events, eventMedia },
  mode: "default",
});

const SAMPLE_TITLE_PREFIX = "[seed-landing-events]";

const sampleEvents = [
  {
    title: `${SAMPLE_TITLE_PREFIX} نمایشگاه گل و گیاه`,
    slug: "seed-landing-events-flower-expo",
    location: "تهران",
    image: "https://picsum.photos/seed/landing-event-flower/400/320",
    daysFromNow: 7,
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} همایش مکانیزاسیون`,
    slug: "seed-landing-events-mechanization",
    location: "اصفهان",
    image: "https://picsum.photos/seed/landing-event-tractor/400/320",
    daysFromNow: 14,
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} جشنواره محصولات ارگانیک`,
    slug: "seed-landing-events-organic",
    location: "شیراز",
    image: "https://picsum.photos/seed/landing-event-organic/400/320",
    daysFromNow: 21,
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} کارگاه آبیاری هوشمند`,
    slug: "seed-landing-events-irrigation",
    location: "مشهد",
    image: "https://picsum.photos/seed/landing-event-irrigation/400/320",
    daysFromNow: 28,
  },
] as const;

async function clearPreviousSamples() {
  const existing = await db
    .select({ id: events.id })
    .from(events)
    .where(like(events.title, `${SAMPLE_TITLE_PREFIX}%`));

  for (const row of existing) {
    await db.delete(eventMedia).where(eq(eventMedia.eventId, row.id));
    await db.delete(events).where(eq(events.id, row.id));
  }
}

async function seedLandingEventsSample() {
  await clearPreviousSamples();

  const now = new Date();

  for (const item of sampleEvents) {
    const startsAt = new Date(now);
    startsAt.setDate(startsAt.getDate() + item.daysFromNow);

    const [inserted] = await db
      .insert(events)
      .values({
        title: item.title,
        slug: item.slug,
        startsAt,
        location: item.location,
        description: "رویداد نمونه برای نمایش در صفحه اصلی",
        category: "نمایشگاه",
        updatedAt: now,
      })
      .$returningId();

    await db.insert(eventMedia).values({
      eventId: inserted.id,
      filePath: item.image,
      mediaKind: "IMAGE",
      sortOrder: 0,
    });
  }

  console.log(`Seeded ${sampleEvents.length} landing events.`);
}

seedLandingEventsSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing events failed:", error);
    await pool.end();
    process.exit(1);
  });
