import { eq, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import {
  cities,
  classifiedListingMedia,
  classifiedListings,
  users,
} from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: {
    users,
    cities,
    classifiedListings,
    classifiedListingMedia,
  },
  mode: "default",
});

const SAMPLE_TITLE_PREFIX = "[seed-landing-ads]";

const sampleAds = [
  {
    title: `${SAMPLE_TITLE_PREFIX} سمپاش باغی`,
    price: "12500000",
    discount: "10",
    image: "https://picsum.photos/seed/landing-ad-sprayer/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} کود NPK`,
    price: "850000",
    discount: null,
    image: "https://picsum.photos/seed/landing-ad-fertilizer/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} تسمه تراکتور`,
    price: "3200000",
    discount: "5",
    image: "https://picsum.photos/seed/landing-ad-belt/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پمپ آب 2 اینچ`,
    price: "4100000",
    discount: null,
    image: "https://picsum.photos/seed/landing-ad-pump/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} بذر گوجه هیبرید`,
    price: "450000",
    discount: null,
    image: "https://picsum.photos/seed/landing-ad-seed/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} قیچی باغبانی`,
    price: "280000",
    discount: "15",
    image: "https://picsum.photos/seed/landing-ad-shears/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} شیلنگ آبیاری`,
    price: "190000",
    discount: null,
    image: "https://picsum.photos/seed/landing-ad-hose/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} سطل محصول 20 لیتری`,
    price: "0",
    isFixedPrice: false,
    discount: null,
    image: "https://picsum.photos/seed/landing-ad-bucket/400/300",
  },
] as const;

async function resolveSeedUserId() {
  const [existingUser] = await db.select({ id: users.id }).from(users).limit(1);
  if (existingUser) return existingUser.id;

  const [inserted] = await db
    .insert(users)
    .values({
      phone: "09120000199",
      firstName: "کاربر",
      lastName: "نمونه",
      role: "CUSTOMER",
      status: "ACTIVE",
      isVerified: true,
    })
    .$returningId();

  return inserted.id;
}

async function resolveSeedCity() {
  const [tehran] = await db
    .select({ id: cities.id, provinceId: cities.provinceId })
    .from(cities)
    .where(eq(cities.name, "تهران"))
    .limit(1);

  if (tehran) return tehran;

  const [fallback] = await db
    .select({ id: cities.id, provinceId: cities.provinceId })
    .from(cities)
    .limit(1);

  if (!fallback) {
    throw new Error("No cities found. Run seed-reference.ts first.");
  }

  return fallback;
}

async function clearPreviousSamples() {
  const existing = await db
    .select({ id: classifiedListings.id })
    .from(classifiedListings)
    .where(like(classifiedListings.title, `${SAMPLE_TITLE_PREFIX}%`));

  if (existing.length === 0) return;

  for (const row of existing) {
    await db.delete(classifiedListingMedia).where(eq(classifiedListingMedia.listingId, row.id));
    await db.delete(classifiedListings).where(eq(classifiedListings.id, row.id));
  }
}

async function seedLandingAdsSample() {
  await clearPreviousSamples();

  const userId = await resolveSeedUserId();
  const city = await resolveSeedCity();
  const now = new Date();

  for (const [index, ad] of sampleAds.entries()) {
    const [inserted] = await db
      .insert(classifiedListings)
      .values({
        userId,
        orderCode: String(49_000_001 + index),
        provinceId: city.provinceId,
        cityId: city.id,
        title: ad.title,
        description: "نمونه آگهی برای نمایش در صفحه اصلی",
        listingType: "SALE",
        price: ad.price,
        isFixedPrice: "isFixedPrice" in ad ? ad.isFixedPrice : true,
        isExchangeable: false,
        discount: ad.discount,
        contactPhone: "09120000199",
        status: "ACTIVE",
        approvalStatus: "APPROVED",
        publishedAt: new Date(now.getTime() - index * 60_000),
        updatedAt: now,
      })
      .$returningId();

    await db.insert(classifiedListingMedia).values({
      listingId: inserted.id,
      filePath: ad.image,
      mediaKind: "IMAGE",
      sortOrder: 0,
    });

    if (index === 2) {
      await db.insert(classifiedListingMedia).values({
        listingId: inserted.id,
        filePath: "https://picsum.photos/seed/landing-ad-belt-video/400/300",
        mediaKind: "VIDEO",
        sortOrder: 1,
      });
    }
  }

  console.log(`Seeded ${sampleAds.length} landing classified listings (ads).`);
}

seedLandingAdsSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing ads failed:", error);
    await pool.end();
    process.exit(1);
  });
