import { eq, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { articles, categories, users } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: { users, categories, articles },
  mode: "default",
});

const SAMPLE_TITLE_PREFIX = "[seed-blog]";

const blogCategories = [
  { name: "کشاورزی", slug: "blog-agriculture", sortOrder: 1 },
  { name: "بازار", slug: "blog-market", sortOrder: 2 },
  { name: "فناوری", slug: "blog-technology", sortOrder: 3 },
] as const;

const samplePosts = [
  {
    title: `${SAMPLE_TITLE_PREFIX} راهنمای کشت گوجه در گلخانه`,
    slug: "seed-blog-tomato-greenhouse",
    categorySlug: "blog-agriculture",
    cover: "https://picsum.photos/seed/blog-tomato/800/490",
    views: 420,
    blogPriority: 2,
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} تحلیل بازار زعفران در فصل برداشت`,
    slug: "seed-blog-saffron-market",
    categorySlug: "blog-market",
    cover: "https://picsum.photos/seed/blog-saffron/800/490",
    views: 380,
    blogPriority: 1,
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} مکانیزاسیون برداشت محصولات`,
    slug: "seed-blog-mechanization",
    categorySlug: "blog-technology",
    cover: "https://picsum.photos/seed/blog-tractor/800/490",
    views: 290,
    blogPriority: 1,
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} مدیریت آبیاری قطره‌ای`,
    slug: "seed-blog-drip-irrigation",
    categorySlug: "blog-agriculture",
    cover: "https://picsum.photos/seed/blog-irrigation/800/490",
    views: 210,
    blogPriority: null,
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} قیمت‌گذاری پسته در صادرات`,
    slug: "seed-blog-pistachio-pricing",
    categorySlug: "blog-market",
    cover: "https://picsum.photos/seed/blog-pistachio/800/490",
    views: 175,
    blogPriority: null,
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پهپاد در مبارزه با آفات`,
    slug: "seed-blog-drone-pests",
    categorySlug: "blog-technology",
    cover: "https://picsum.photos/seed/blog-drone/800/490",
    views: 520,
    blogPriority: 1,
  },
] as const;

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

async function clearPreviousSamples() {
  await db.delete(articles).where(like(articles.title, `${SAMPLE_TITLE_PREFIX}%`));
  await db.delete(categories).where(like(categories.slug, "blog-%"));
}

async function seedBlogSample() {
  await clearPreviousSamples();

  const authorUserId = await resolveSeedUserId();
  const now = new Date();
  const categoryIds = new Map<string, number>();

  for (const category of blogCategories) {
    const [inserted] = await db
      .insert(categories)
      .values({
        domain: "BLOG",
        name: category.name,
        slug: category.slug,
        sortOrder: category.sortOrder,
        status: "ACTIVE",
      })
      .$returningId();

    categoryIds.set(category.slug, inserted.id);
  }

  for (const [index, post] of samplePosts.entries()) {
    const categoryId = categoryIds.get(post.categorySlug);
    if (!categoryId) continue;

    await db.insert(articles).values({
      authorUserId,
      title: post.title,
      slug: post.slug,
      excerpt: "خلاصه مقاله نمونه برای صفحه مجله.",
      body: "متن کامل مقاله نمونه.\n\nاین محتوا برای تست صفحه مجله ایجاد شده است.",
      coverImagePath: post.cover,
      categoryId,
      blogPriority: post.blogPriority,
      status: "PUBLISHED",
      approvalStatus: "APPROVED",
      publishedAt: new Date(now.getTime() - index * 180_000),
      viewCount: post.views,
      updatedAt: now,
    });
  }

  console.log(`Seeded ${blogCategories.length} blog categories and ${samplePosts.length} blog posts.`);
}

seedBlogSample()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
