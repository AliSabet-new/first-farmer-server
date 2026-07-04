import { eq, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { articles, users } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: { users, articles },
  mode: "default",
});

const SAMPLE_TITLE_PREFIX = "[seed-landing-news]";

const sampleNews = [
  {
    title: `${SAMPLE_TITLE_PREFIX} افزایش صادرات زعفران در فصل برداشت`,
    slug: "seed-landing-news-saffron-export",
    cover: "https://picsum.photos/seed/landing-news-saffron/800/490",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} راهکارهای مقابله با سرمازدگی باغات`,
    slug: "seed-landing-news-frost-protection",
    cover: "https://picsum.photos/seed/landing-news-frost/800/490",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} قیمت گندم در بازارهای منطقه‌ای`,
    slug: "seed-landing-news-wheat-price",
    cover: "https://picsum.photos/seed/landing-news-wheat/800/490",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} آغاز کشت گوجه در گلخانه‌های مدرن`,
    slug: "seed-landing-news-tomato-greenhouse",
    cover: "https://picsum.photos/seed/landing-news-tomato/800/490",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} حمایت دولت از مکانیزاسیون کشاورزی`,
    slug: "seed-landing-news-mechanization",
    cover: "https://picsum.photos/seed/landing-news-tractor/800/490",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} صادرات پسته با رشد ۱۲ درصدی`,
    slug: "seed-landing-news-pistachio-export",
    cover: "https://picsum.photos/seed/landing-news-pistachio/800/490",
  },
] as const;

async function resolveSeedUserId() {
  const [existingUser] = await db.select({ id: users.id }).from(users).limit(1);
  if (existingUser) return existingUser.id;

  const [inserted] = await db
    .insert(users)
    .values({
      phone: "09120000299",
      firstName: "کاربر",
      lastName: "نمونه",
      role: "CUSTOMER",
      status: "ACTIVE",
      isVerified: true,
    })
    .$returningId();

  return inserted.id;
}

async function clearPreviousSamples() {
  await db.delete(articles).where(like(articles.title, `${SAMPLE_TITLE_PREFIX}%`));
}

async function seedLandingNewsSample() {
  await clearPreviousSamples();

  const authorUserId = await resolveSeedUserId();
  const now = new Date();

  for (const [index, item] of sampleNews.entries()) {
    await db.insert(articles).values({
      authorUserId,
      title: item.title,
      slug: item.slug,
      excerpt: "خبر نمونه برای نمایش در صفحه اصلی",
      body: "متن کامل خبر نمونه برای نمایش در صفحه اصلی.",
      coverImagePath: item.cover,
      status: "PUBLISHED",
      approvalStatus: "APPROVED",
      publishedAt: new Date(now.getTime() - index * 120_000),
      updatedAt: now,
    });
  }

  console.log(`Seeded ${sampleNews.length} landing news articles.`);
}

seedLandingNewsSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing news failed:", error);
    await pool.end();
    process.exit(1);
  });
