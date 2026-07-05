import { eq, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import {
  cities,
  ownerProductRegistrationMedia,
  ownerProductRegistrations,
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
    ownerProductRegistrations,
    ownerProductRegistrationMedia,
  },
  mode: "default",
});

const SAMPLE_TITLE_PREFIX = "[seed-landing]";

const sampleProducts = [
  {
    title: `${SAMPLE_TITLE_PREFIX} سیب درختی تازه`,
    price: "85000",
    weight: "2.5",
    image: "https://picsum.photos/seed/landing-apple/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پرتقال تامسون`,
    price: "62000",
    weight: "1.8",
    image: "https://picsum.photos/seed/landing-orange/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} گوجه فرنگی گلخانه‌ای`,
    price: "28000",
    weight: "0.8",
    image: "https://picsum.photos/seed/landing-tomato/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} خیار درباری`,
    price: "35000",
    weight: "0.5",
    image: "https://picsum.photos/seed/landing-cucumber/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} سیب زمینی درجه یک`,
    price: "42000",
    weight: "3",
    image: "https://picsum.photos/seed/landing-potato/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پیاز قرمز`,
    price: "31000",
    weight: "1.2",
    image: "https://picsum.photos/seed/landing-onion/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} هویج تازه`,
    price: "24000",
    weight: "0.9",
    image: "https://picsum.photos/seed/landing-carrot/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} کلم بروکلی`,
    price: "0",
    weight: "0.6",
    isFixedPrice: false,
    image: "https://picsum.photos/seed/landing-broccoli/400/300",
  },
] as const;

async function resolveSeedUserId() {
  const [existingUser] = await db.select({ id: users.id }).from(users).limit(1);

  if (existingUser) return existingUser.id;

  const [inserted] = await db
    .insert(users)
    .values({
      phone: "09120000099",
      firstName: "کاربر",
      lastName: "نمونه",
      role: "CUSTOMER",
      status: "ACTIVE",
      isVerified: true,
    })
    .$returningId();

  return inserted.id;
}

async function resolveSeedCityId() {
  const [tehran] = await db
    .select({ id: cities.id })
    .from(cities)
    .where(eq(cities.name, "تهران"))
    .limit(1);

  if (tehran) return tehran.id;

  const [fallback] = await db.select({ id: cities.id }).from(cities).limit(1);
  if (!fallback) {
    throw new Error("No cities found. Run seed-reference.ts first.");
  }

  return fallback.id;
}

async function clearPreviousSamples() {
  const existing = await db
    .select({ id: ownerProductRegistrations.id })
    .from(ownerProductRegistrations)
    .where(like(ownerProductRegistrations.title, `${SAMPLE_TITLE_PREFIX}%`));

  if (existing.length === 0) return;

  const ids = existing.map((row) => row.id);

  for (const id of ids) {
    await db.delete(ownerProductRegistrationMedia).where(eq(ownerProductRegistrationMedia.registrationId, id));
    await db.delete(ownerProductRegistrations).where(eq(ownerProductRegistrations.id, id));
  }
}

async function seedLandingOwnerProductsSample() {
  await clearPreviousSamples();

  const userId = await resolveSeedUserId();
  const cityId = await resolveSeedCityId();
  const now = new Date();

  for (const [index, product] of sampleProducts.entries()) {
    const [inserted] = await db
      .insert(ownerProductRegistrations)
      .values({
        userId,
        cityId,
        orderCode: String(39_000_001 + index),
        title: product.title,
        description: "نمونه محصول برای نمایش در صفحه اصلی",
        phone: "09120000099",
        price: product.price,
        weight: product.weight,
        isFixedPrice: "isFixedPrice" in product ? product.isFixedPrice : true,
        isExchangeable: false,
        status: "ACTIVE",
        approvalStatus: "APPROVED",
        publishedAt: new Date(now.getTime() - index * 60_000),
        updatedAt: now,
      })
      .$returningId();

    await db.insert(ownerProductRegistrationMedia).values({
      registrationId: inserted.id,
      filePath: product.image,
      mediaKind: "IMAGE",
      sortOrder: 0,
    });

    if (index === 1) {
      await db.insert(ownerProductRegistrationMedia).values({
        registrationId: inserted.id,
        filePath: "https://picsum.photos/seed/landing-orange-video-cover/400/300",
        mediaKind: "VIDEO",
        sortOrder: 1,
      });
    }
  }

  console.log(`Seeded ${sampleProducts.length} landing owner products with images.`);
}

seedLandingOwnerProductsSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing owner products failed:", error);
    await pool.end();
    process.exit(1);
  });
