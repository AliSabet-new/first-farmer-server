/**
 * Idempotent demo seed for the /ads feed: classified listings with local images.
 * Run from server/: bun scripts/seed-classified-ads-sample.ts
 */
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

const SAMPLE_TITLE_PREFIX = "[seed-ads]";

const sampleAds = [
  {
    title: `${SAMPLE_TITLE_PREFIX} سمپاش باغی ۲۰ لیتری`,
    description: "سمپاش دستی با موتور بنزینی، کم‌کارکرد و آماده تحویل.",
    price: "12500000",
    discount: "10",
    cityName: "تهران",
    latitude: "35.6892000",
    longitude: "51.3890000",
    district: "ورامین",
    image: "public/classified-listings/upload-chatgpt-image-jul-12,-2026,-08_57_44-am-1784029516359-zgd97h.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} کود NPK ۲۰-۲۰-۲۰`,
    description: "کود شیمیایی درجه یک، بسته ۵۰ کیلویی.",
    price: "850000",
    discount: null,
    cityName: "اصفهان",
    latitude: "32.6546000",
    longitude: "51.6680000",
    district: "خمینی‌شهر",
    image: "public/classified-listings/upload-whatsapp-image-2026-06-20-at-11.02.33-1783572556808-1ad98i.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} تسمه تراکتور MF285`,
    description: "تسمه اصلی تراکتور، اورجینال و نو.",
    price: "3200000",
    discount: "5",
    cityName: "شیراز",
    latitude: "29.5918000",
    longitude: "52.5837000",
    district: "مرودشت",
    image: "public/classified-listings/upload-whatsapp-image-2026-06-20-at-11.13.59-(2)-1783572556792-etoxhd.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} پمپ آب ۲ اینچ دیزلی`,
    description: "پمپ آب کشاورزی با دهانه ۲ اینچ، سالم و تست‌شده.",
    price: "4100000",
    discount: null,
    cityName: "مشهد",
    latitude: "36.2605000",
    longitude: "59.6168000",
    district: "نیشابور",
    image: "public/classified-listings/upload-whatsapp-image-2026-06-20-at-11.13.59-1783572710954-hpx5rp.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} بذر گوجه هیبرید`,
    description: "بذر گوجه گلخانه‌ای مقاوم به بیماری، بسته ۱۰۰۰ تایی.",
    price: "450000",
    discount: null,
    cityName: "کرج",
    latitude: "35.8400000",
    longitude: "50.9391000",
    district: "فردیس",
    image: "public/classified-listings/upload-whatsapp-image-2026-07-15-at-13.41.38-1784795578746-shre9y.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} قیچی باغبانی حرفه‌ای`,
    description: "قیچی باغبانی فولادی، تیز و مناسب هرس درختان میوه.",
    price: "280000",
    discount: "15",
    cityName: "تبریز",
    latitude: "38.0962000",
    longitude: "46.2738000",
    district: "اسکو",
    image: "public/classified-listings/upload-whatsapp-image-2026-06-20-at-11.13.59-(1)-1783572556769-0883dh.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} شیلنگ آبیاری قطره‌ای`,
    description: "شیلنگ آبیاری ۱۰۰ متری با اتصالات کامل.",
    price: "190000",
    discount: null,
    cityName: "اهواز",
    latitude: "31.3183000",
    longitude: "48.6706000",
    district: "بندر ماهشهر",
    image: "public/classified-listings/upload-whatsapp-image-2026-06-22-at-09.15.56-1784095949911-ychb2o.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} سطل برداشت محصول`,
    description: "سطل پلاستیکی ۲۰ لیتری مناسب برداشت میوه و سبزی.",
    price: "0",
    isFixedPrice: false,
    isNegotiable: true,
    discount: null,
    cityName: "رشت",
    latitude: "37.2808000",
    longitude: "49.5832000",
    district: "لشت نشا",
    image: "public/classified-listings/upload-minimalist_produce_prices_v1-(1)-1784096364189-hqit7i.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} علف‌کش گلیفوسات`,
    description: "علف‌کش غیرانتخابی، گالن ۲۰ لیتری.",
    price: "1650000",
    discount: null,
    cityName: "کرمان",
    latitude: "30.2839000",
    longitude: "57.0834000",
    district: "رفسنجان",
    image: "public/classified-listings/upload-whatsapp-image-2026-07-15-at-12.08.51-1784109827149-a9nyoj.webp",
  },
  {
    title: `${SAMPLE_TITLE_PREFIX} دستگاه بذرکار تک‌ردیفی`,
    description: "بذرکار دستی برای کشت ذرت و سویا، تقریباً نو.",
    price: "8900000",
    discount: "8",
    cityName: "همدان",
    latitude: "34.7983000",
    longitude: "48.5146000",
    district: "ملایر",
    image: "public/classified-listings/upload-whatsapp-image-2026-07-15-at-14.01.25-1784795578649-kw0oh7.webp",
  },
] as const;

async function resolveSeedUserId() {
  const [existingUser] = await db.select({ id: users.id }).from(users).limit(1);
  if (existingUser) return existingUser.id;

  const [inserted] = await db
    .insert(users)
    .values({
      phone: "09120000188",
      firstName: "کاربر",
      lastName: "نمونه",
      role: "CUSTOMER",
      status: "ACTIVE",
      isVerified: true,
    })
    .$returningId();

  return inserted.id;
}

async function resolveCity(cityName: string) {
  const [match] = await db
    .select({ id: cities.id, provinceId: cities.provinceId })
    .from(cities)
    .where(eq(cities.name, cityName))
    .limit(1);

  if (match) return match;

  const [fallback] = await db
    .select({ id: cities.id, provinceId: cities.provinceId })
    .from(cities)
    .limit(1);

  if (!fallback) {
    throw new Error("No cities found. Run bun run db:seed first.");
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

async function seedClassifiedAdsSample() {
  await clearPreviousSamples();

  const userId = await resolveSeedUserId();
  const now = new Date();

  for (const [index, ad] of sampleAds.entries()) {
    const city = await resolveCity(ad.cityName);

    const [inserted] = await db
      .insert(classifiedListings)
      .values({
        userId,
        orderCode: String(48_000_001 + index),
        provinceId: city.provinceId,
        cityId: city.id,
        title: ad.title,
        description: ad.description,
        listingType: "SALE",
        price: ad.price,
        isFixedPrice: "isFixedPrice" in ad ? ad.isFixedPrice : true,
        isNegotiable: "isNegotiable" in ad ? ad.isNegotiable : false,
        isExchangeable: false,
        discount: ad.discount,
        latitude: ad.latitude,
        longitude: ad.longitude,
        district: ad.district,
        contactPhone: "09120000188",
        status: "ACTIVE",
        approvalStatus: "APPROVED",
        publishedAt: new Date(now.getTime() - index * 90_000),
        updatedAt: now,
      })
      .$returningId();

    await db.insert(classifiedListingMedia).values({
      listingId: inserted.id,
      filePath: ad.image,
      mediaKind: "IMAGE",
      sortOrder: 0,
    });
  }

  console.log(`Seeded ${sampleAds.length} classified ads for /ads feed.`);
}

seedClassifiedAdsSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding classified ads failed:", error);
    await pool.end();
    process.exit(1);
  });
