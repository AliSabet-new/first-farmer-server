/**
 * Idempotent demo seed for /blog explore: tags + published articles.
 * Run from server/: bun scripts/seed-blog-sample.ts
 */
import { and, eq, inArray, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { articleTags, articles, tags, users } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: { users, articles, tags, articleTags },
  mode: "default",
});

const SAMPLE_TITLE_PREFIX = "[seed-blog]";
const CONTENT_SCOPE = "CONTENT" as const;

const sampleTags = [
  { name: "خبر", slug: "khabar" },
  { name: "آموزشی", slug: "amoozeshi" },
  { name: "ویدیو", slug: "video" },
  { name: "تجربه", slug: "tajrobe" },
  { name: "پادکست", slug: "podcast" },
  { name: "تحلیل بازار", slug: "tahlil-bazar" },
  { name: "رویداد", slug: "rooydad" },
  { name: "باغداری", slug: "baghdari" },
  { name: "زراعت", slug: "zeraat" },
  { name: "دام و طیور", slug: "dam-toyur" },
  { name: "نهاده‌ها", slug: "nehadeh" },
  { name: "تجهیزات", slug: "tajhizats" },
  { name: "هواشناسی", slug: "havashenasi" },
] as const;

type SampleTagSlug = (typeof sampleTags)[number]["slug"];

const samplePosts: Array<{
  title: string;
  slug: string;
  cover: string;
  views: number;
  blogPriority: number | null;
  kind: "ARTICLE" | "NEWS";
  tagSlugs: SampleTagSlug[];
  excerpt: string;
}> = [
  {
    title: `${SAMPLE_TITLE_PREFIX} هشدار هواشناسی برای کشاورزان جنوب`,
    slug: "seed-blog-weather-alert",
    cover: "https://picsum.photos/seed/blog-weather/900/560",
    views: 640,
    blogPriority: 2,
    kind: "NEWS",
    tagSlugs: ["khabar", "havashenasi"],
    excerpt: "سامانه بارشی جدید طی ۴۸ ساعت آینده وارد استان‌های جنوبی می‌شود.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} آموزش هرس درختان پسته`,
    slug: "seed-blog-pistachio-prune",
    cover: "https://picsum.photos/seed/blog-prune/800/490",
    views: 410,
    blogPriority: 1,
    kind: "ARTICLE",
    tagSlugs: ["amoozeshi", "baghdari"],
    excerpt: "گام‌به‌گام هرس زمستانه برای افزایش باردهی باغ پسته.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} ویدیو: سم‌پاشی دقیق با پهپاد`,
    slug: "seed-blog-drone-spray-video",
    cover: "https://picsum.photos/seed/blog-drone-spray/900/500",
    views: 890,
    blogPriority: 1,
    kind: "ARTICLE",
    tagSlugs: ["video", "tajhizats", "amoozeshi"],
    excerpt: "نمایش عملی سم‌پاشی مزارع وسیع با پهپادهای کشاورزی.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} تجربه کشت گلخانه‌ای خیار`,
    slug: "seed-blog-cucumber-experience",
    cover: "https://picsum.photos/seed/blog-cucumber/800/490",
    views: 305,
    blogPriority: 1,
    kind: "ARTICLE",
    tagSlugs: ["tajrobe", "zeraat"],
    excerpt: "نتایج یک فصل کشت خیار گلخانه‌ای در استان اصفهان.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} تحلیل بازار زعفران در فصل برداشت`,
    slug: "seed-blog-saffron-market",
    cover: "https://picsum.photos/seed/blog-saffron/800/490",
    views: 520,
    blogPriority: null,
    kind: "ARTICLE",
    tagSlugs: ["tahlil-bazar", "khabar"],
    excerpt: "روند قیمت و تقاضای صادراتی زعفران در هفته‌های اخیر.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} مدیریت آبیاری قطره‌ای`,
    slug: "seed-blog-drip-irrigation",
    cover: "https://picsum.photos/seed/blog-irrigation/800/490",
    views: 275,
    blogPriority: null,
    kind: "ARTICLE",
    tagSlugs: ["amoozeshi", "zeraat"],
    excerpt: "نکات اجرایی برای کاهش مصرف آب و افزایش راندمان.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} نمایشگاه ماشین‌آلات کشاورزی شیراز`,
    slug: "seed-blog-shiraz-expo",
    cover: "https://picsum.photos/seed/blog-expo/800/490",
    views: 198,
    blogPriority: null,
    kind: "NEWS",
    tagSlugs: ["rooydad", "tajhizats"],
    excerpt: "زمان‌بندی و غرفه‌های ویژه رویداد ماشین‌آلات کشاورزی.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} ویدیو: برداشت مکانیزه گندم`,
    slug: "seed-blog-wheat-harvest-video",
    cover: "https://picsum.photos/seed/blog-wheat/900/500",
    views: 710,
    blogPriority: null,
    kind: "ARTICLE",
    tagSlugs: ["video", "zeraat"],
    excerpt: "مقایسه روش‌های سنتی و مکانیزه در برداشت گندم.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} قیمت‌گذاری پسته در صادرات`,
    slug: "seed-blog-pistachio-pricing",
    cover: "https://picsum.photos/seed/blog-pistachio/800/490",
    views: 233,
    blogPriority: null,
    kind: "ARTICLE",
    tagSlugs: ["tahlil-bazar", "baghdari"],
    excerpt: "عوامل مؤثر بر قیمت توافقی پسته در بازار صادراتی.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} تجربه کوددهی ارگانیک در باغ مرکبات`,
    slug: "seed-blog-organic-fertilizer",
    cover: "https://picsum.photos/seed/blog-citrus/800/490",
    views: 156,
    blogPriority: null,
    kind: "ARTICLE",
    tagSlugs: ["tajrobe", "nehadeh", "baghdari"],
    excerpt: "نتیجه آزمایش کودهای آلی در افزایش کیفیت میوه.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} راهنمای انتخاب خوراک دام`,
    slug: "seed-blog-livestock-feed",
    cover: "https://picsum.photos/seed/blog-livestock/800/490",
    views: 188,
    blogPriority: null,
    kind: "ARTICLE",
    tagSlugs: ["dam-toyur", "nehadeh", "amoozeshi"],
    excerpt: "ترکیب مناسب خوراک برای افزایش بهره‌وری گله.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پیش‌بینی بارش هفته آینده`,
    slug: "seed-blog-rain-forecast",
    cover: "https://picsum.photos/seed/blog-rain/900/560",
    views: 420,
    blogPriority: null,
    kind: "NEWS",
    tagSlugs: ["havashenasi", "khabar"],
    excerpt: "نقشه بارش و توصیه‌های زراعی برای هفته پیش رو.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} معرفی بذرهای مقاوم به خشکی`,
    slug: "seed-blog-drought-seeds",
    cover: "https://picsum.photos/seed/blog-seeds/800/490",
    views: 260,
    blogPriority: null,
    kind: "ARTICLE",
    tagSlugs: ["nehadeh", "zeraat"],
    excerpt: "گزینه‌های بذر مناسب اقلیم‌های کم‌آب.",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} نگهداری کمباین قبل از فصل`,
    slug: "seed-blog-combine-care",
    cover: "https://picsum.photos/seed/blog-combine/800/490",
    views: 145,
    blogPriority: null,
    kind: "ARTICLE",
    tagSlugs: ["tajhizats", "amoozeshi"],
    excerpt: "چک‌لیست سرویس دوره‌ای کمباین برای شروع فصل.",
  },
];

async function resolveSeedUserId() {
  const [existingUser] = await db.select({ id: users.id }).from(users).limit(1);
  if (existingUser) return existingUser.id;

  const [inserted] = await db
    .insert(users)
    .values({
      phone: "09120000399",
      firstName: "نویسنده",
      lastName: "مجله",
      role: "CUSTOMER",
      status: "ACTIVE",
      isVerified: true,
    })
    .$returningId();

  return inserted.id;
}

async function ensureTags() {
  const tagIdBySlug = new Map<string, number>();

  for (const tag of sampleTags) {
    const [existing] = await db
      .select({ id: tags.id, name: tags.name, slug: tags.slug })
      .from(tags)
      .where(and(eq(tags.scope, CONTENT_SCOPE), eq(tags.slug, tag.slug)))
      .limit(1);

    if (existing) {
      tagIdBySlug.set(existing.slug, existing.id);
      continue;
    }

    const [inserted] = await db
      .insert(tags)
      .values({ name: tag.name, slug: tag.slug, scope: CONTENT_SCOPE })
      .$returningId();

    if (inserted) tagIdBySlug.set(tag.slug, inserted.id);
  }

  return tagIdBySlug;
}

async function clearPreviousSamples() {
  const previous = await db
    .select({ id: articles.id })
    .from(articles)
    .where(like(articles.title, `${SAMPLE_TITLE_PREFIX}%`));

  const ids = previous.map((row) => row.id);
  if (ids.length === 0) return;

  await db.delete(articleTags).where(inArray(articleTags.articleId, ids));
  await db.delete(articles).where(inArray(articles.id, ids));
}

async function seedBlogSample() {
  await clearPreviousSamples();

  const authorUserId = await resolveSeedUserId();
  const tagIdBySlug = await ensureTags();
  const now = new Date();

  for (const [index, post] of samplePosts.entries()) {
    const [inserted] = await db
      .insert(articles)
      .values({
        authorUserId,
        title: post.title,
        slug: post.slug,
        kind: post.kind,
        excerpt: post.excerpt,
        body: `<p>${post.excerpt}</p><p>متن کامل مقاله نمونه برای تست صفحه مجله.</p>`,
        coverImagePath: post.cover,
        blogPriority: post.blogPriority,
        status: "PUBLISHED",
        approvalStatus: "APPROVED",
        publishedAt: new Date(now.getTime() - index * 45 * 60_000),
        viewCount: post.views,
        updatedAt: now,
      })
      .$returningId();

    if (!inserted) continue;

    const tagIds = post.tagSlugs
      .map((slug) => tagIdBySlug.get(slug))
      .filter((id): id is number => typeof id === "number");

    if (tagIds.length > 0) {
      await db.insert(articleTags).values(tagIds.map((tagId) => ({ articleId: inserted.id, tagId })));
    }
  }

  console.log(`Seeded ${sampleTags.length} content tags (ensured).`);
  console.log(`Seeded ${samplePosts.length} blog posts with tags.`);
}

seedBlogSample()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
