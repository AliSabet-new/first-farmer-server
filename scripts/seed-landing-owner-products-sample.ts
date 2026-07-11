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

/** Sample products spread across Iran for the /map page. */
const sampleProducts = [
  {
    title: `${SAMPLE_TITLE_PREFIX} سیب درختی تازه`,
    price: "85000",
    weight: "2.5",
    cityName: "تهران",
    latitude: "35.6892000",
    longitude: "51.3890000",
    district: "تجریش",
    image: "https://picsum.photos/seed/map-apple/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پرتقال تامسون`,
    price: "62000",
    weight: "1.8",
    cityName: "شیراز",
    latitude: "29.5918000",
    longitude: "52.5837000",
    district: "قصرالدشت",
    image: "https://picsum.photos/seed/map-orange/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} گوجه فرنگی گلخانه‌ای`,
    price: "28000",
    weight: "0.8",
    cityName: "اصفهان",
    latitude: "32.6546000",
    longitude: "51.6680000",
    district: "برخوار",
    image: "https://picsum.photos/seed/map-tomato/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} خیار درباری`,
    price: "35000",
    weight: "0.5",
    cityName: "کرج",
    latitude: "35.8400000",
    longitude: "50.9391000",
    district: "ماهدشت",
    image: "https://picsum.photos/seed/map-cucumber/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} سیب زمینی درجه یک`,
    price: "42000",
    weight: "3",
    cityName: "همدان",
    latitude: "34.7983000",
    longitude: "48.5146000",
    district: "بهار",
    image: "https://picsum.photos/seed/map-potato/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پیاز قرمز`,
    price: "31000",
    weight: "1.2",
    cityName: "تبریز",
    latitude: "38.0962000",
    longitude: "46.2738000",
    district: "باسمنج",
    image: "https://picsum.photos/seed/map-onion/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} هویج تازه`,
    price: "24000",
    weight: "0.9",
    cityName: "مشهد",
    latitude: "36.2605000",
    longitude: "59.6168000",
    district: "طرقبه",
    image: "https://picsum.photos/seed/map-carrot/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} برنج طارم`,
    price: "185000",
    weight: "10",
    cityName: "رشت",
    latitude: "37.2808000",
    longitude: "49.5832000",
    district: "خمام",
    image: "https://picsum.photos/seed/map-rice/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} خرمای مضافتی`,
    price: "145000",
    weight: "5",
    cityName: "کرمان",
    latitude: "30.2839000",
    longitude: "57.0834000",
    district: "بم",
    image: "https://picsum.photos/seed/map-date/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پسته اکبری`,
    price: "980000",
    weight: "1",
    cityName: "یزد",
    latitude: "31.8974000",
    longitude: "54.3569000",
    district: "اردکان",
    image: "https://picsum.photos/seed/map-pistachio/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} انگور یاقوتی`,
    price: "78000",
    weight: "2",
    cityName: "ارومیه",
    latitude: "37.5527000",
    longitude: "45.0761000",
    district: "نازلو",
    image: "https://picsum.photos/seed/map-grape/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} هندوانه شب‌یلدا`,
    price: "18000",
    weight: "8",
    cityName: "اهواز",
    latitude: "31.3183000",
    longitude: "48.6706000",
    district: "باوی",
    image: "https://picsum.photos/seed/map-watermelon/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} زعفران نگین`,
    price: "12500000",
    weight: "0.01",
    cityName: "مشهد",
    latitude: "36.2972000",
    longitude: "59.6057000",
    district: "طرق",
    image: "https://picsum.photos/seed/map-saffron/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} لیموترش جهرم`,
    price: "55000",
    weight: "1.5",
    cityName: "شیراز",
    latitude: "28.5000000",
    longitude: "53.5600000",
    district: "جهرم",
    image: "https://picsum.photos/seed/map-lemon/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} گردوی تویسرکان`,
    price: "420000",
    weight: "2",
    cityName: "همدان",
    latitude: "34.5480000",
    longitude: "48.4470000",
    district: "تویسرکان",
    image: "https://picsum.photos/seed/map-walnut/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} کیوی رودسر`,
    price: "95000",
    weight: "1",
    cityName: "رشت",
    latitude: "37.1370000",
    longitude: "50.2880000",
    district: "رودسر",
    image: "https://picsum.photos/seed/map-kiwi/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} انار ساوه`,
    price: "68000",
    weight: "3",
    cityName: "اراک",
    latitude: "35.0213000",
    longitude: "50.3566000",
    district: "ساوه",
    image: "https://picsum.photos/seed/map-pomegranate/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} سیر همدان`,
    price: "110000",
    weight: "1",
    cityName: "همدان",
    latitude: "34.8600000",
    longitude: "48.3200000",
    district: "اسدآباد",
    image: "https://picsum.photos/seed/map-garlic/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} بادام سنگی`,
    price: "520000",
    weight: "1",
    cityName: "کرمانشاه",
    latitude: "34.3142000",
    longitude: "47.0650000",
    district: "صحنه",
    image: "https://picsum.photos/seed/map-almond/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} چای لاهیجان`,
    price: "260000",
    weight: "0.5",
    cityName: "رشت",
    latitude: "37.2070000",
    longitude: "50.0040000",
    district: "لاهیجان",
    image: "https://picsum.photos/seed/map-tea/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} موز چابهار`,
    price: "72000",
    weight: "2",
    cityName: "زاهدان",
    latitude: "25.2919000",
    longitude: "60.6430000",
    district: "چابهار",
    image: "https://picsum.photos/seed/map-banana/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} گندم آبی`,
    price: "32000",
    weight: "50",
    cityName: "گرگان",
    latitude: "36.8456000",
    longitude: "54.4393000",
    district: "آق‌قلا",
    image: "https://picsum.photos/seed/map-wheat/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} ماهی قزل‌آلا`,
    price: "285000",
    weight: "2",
    cityName: "سنندج",
    latitude: "35.3219000",
    longitude: "46.9862000",
    district: "کامیاران",
    image: "https://picsum.photos/seed/map-fish/400/300",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} خرمای پیارم`,
    price: "210000",
    weight: "3",
    cityName: "بندرعباس",
    latitude: "27.1832000",
    longitude: "56.2666000",
    district: "حاجی‌آباد",
    image: "https://picsum.photos/seed/map-piarom/400/300",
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

async function resolveCityId(cityName: string, fallbackId: number) {
  const [match] = await db
    .select({ id: cities.id })
    .from(cities)
    .where(eq(cities.name, cityName))
    .limit(1);

  return match?.id ?? fallbackId;
}

async function resolveFallbackCityId() {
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

  for (const row of existing) {
    await db
      .delete(ownerProductRegistrationMedia)
      .where(eq(ownerProductRegistrationMedia.registrationId, row.id));
    await db.delete(ownerProductRegistrations).where(eq(ownerProductRegistrations.id, row.id));
  }
}

async function seedLandingOwnerProductsSample() {
  await clearPreviousSamples();

  const userId = await resolveSeedUserId();
  const fallbackCityId = await resolveFallbackCityId();
  const now = new Date();

  for (const [index, product] of sampleProducts.entries()) {
    const cityId = await resolveCityId(product.cityName, fallbackCityId);

    const [inserted] = await db
      .insert(ownerProductRegistrations)
      .values({
        userId,
        cityId,
        orderCode: String(39_000_001 + index),
        title: product.title,
        description: `نمونه محصول نقشه — ${product.cityName}`,
        phone: "09120000099",
        price: product.price,
        weight: product.weight,
        latitude: product.latitude,
        longitude: product.longitude,
        district: product.district,
        address: `${product.district}، ${product.cityName}`,
        isFixedPrice: true,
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
  }

  console.log(`Seeded ${sampleProducts.length} map products with lat/lng across Iran.`);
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
