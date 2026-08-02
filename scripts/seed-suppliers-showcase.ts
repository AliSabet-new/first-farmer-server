/**
 * Rich demo suppliers for /suppliers feed and /businesses/:slug previews.
 * Seeds approved businesses, supplier profiles, catalog products, co-workers, and reviews.
 *
 * Prerequisites:
 *   bun run db:seed
 *   bun scripts/seed-business-foundation.ts
 *
 * Run: bun scripts/seed-suppliers-showcase.ts
 */
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import {
  businessCoworkers,
  businessProfiles,
  businessSupplierProfiles,
  businessTypeMembers,
  businessTypes,
  catalogProducts,
  cities,
  listingReviews,
  provinces,
  supplierApplications,
  supplierProductMedia,
  supplierProducts,
  users,
} from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { mode: "default" });

const REVIEWER_PHONE = "09129999999";

type SupplierSeed = {
  phone: string;
  firstName: string;
  lastName: string;
  slug: string;
  displayName: string;
  description: string;
  addressLine: string;
  cityName: string;
  latitude: string;
  longitude: string;
  trustLevel: number;
  yearsOfExperience: number;
  supplierRoles: Array<"FARMER" | "TRADER" | "WHOLESALE" | "EXPORTER" | "COLD_STORAGE">;
  activityScopes: Array<"SELL" | "BUY" | "EXPORT" | "CONTINUOUS_SUPPLY" | "LONG_TERM_CONTRACT">;
  interestTags: string[];
  offeredServices: string[];
  coverageNationwide?: boolean;
  coverageExport?: boolean;
  imageSeed: string;
  products: Array<{
    title: string;
    catalogSlug?: string;
    unit?: "TON" | "KG";
    capacityAmount?: string;
    capacityUnit?: "TON" | "KG";
    capacityPeriod?: "MONTH" | "YEAR";
    description?: string;
    imageSeed: string;
  }>;
  coworkers: Array<{
    name: string;
    specialty: string;
    phone?: string;
    description?: string;
    imageSeed: string;
  }>;
};

const SUPPLIERS: SupplierSeed[] = [
  {
    phone: "09120000001",
    firstName: "حسین",
    lastName: "محمدی",
    slug: "tamin-gostar-sabz",
    displayName: "تأمین گستر سبز",
    description:
      "بیش از ۱۲ سال سابقه تأمین غلات و نهاده‌های کشاورزی برای دامداری‌ها و کارخانه‌های خوراک. ارسال به سراسر کشور با تضمین کیفیت و قیمت رقابتی.",
    addressLine: "جاده قدیم کرج، انبار غلات شماره ۳",
    cityName: "تهران",
    latitude: "35.6892000",
    longitude: "51.3890000",
    trustLevel: 2,
    yearsOfExperience: 12,
    supplierRoles: ["FARMER", "WHOLESALE"],
    activityScopes: ["SELL", "CONTINUOUS_SUPPLY"],
    interestTags: ["گندم", "جو", "ذرت", "کود و نهاده"],
    offeredServices: ["تأمین عمده غلات", "بارگیری و ارسال", "قرارداد بلندمدت"],
    coverageNationwide: true,
    imageSeed: "supplier-sabz",
    products: [
      {
        title: "گندم درجه یک",
        catalogSlug: "wheat",
        unit: "TON",
        capacityAmount: "500",
        capacityUnit: "TON",
        capacityPeriod: "MONTH",
        description: "گندم خوراکی و بذری با رطوبت استاندارد، مناسب کارخانه‌های آرد و دامداری.",
        imageSeed: "product-wheat",
      },
      {
        title: "جو دامی",
        catalogSlug: "barley",
        unit: "TON",
        capacityAmount: "300",
        capacityUnit: "TON",
        capacityPeriod: "MONTH",
        description: "جو دامی مرغوب با تحویل فوری در انبار تهران.",
        imageSeed: "product-barley",
      },
      {
        title: "ذرت علوفه‌ای",
        catalogSlug: "corn",
        unit: "TON",
        capacityAmount: "200",
        capacityUnit: "TON",
        capacityPeriod: "MONTH",
        description: "ذرت علوفه‌ای با کیفیت یکنواخت برای دامداری‌های صنعتی.",
        imageSeed: "product-corn",
      },
    ],
    coworkers: [
      {
        name: "احمد رضایی",
        specialty: "گندم و جو",
        phone: "09121112233",
        description: "کشاورز همکار در دشت ورامین — ظرفیت ۸۰ تن ماهانه",
        imageSeed: "coworker-ahmad",
      },
      {
        name: "مهدی کریمی",
        specialty: "ذرت",
        phone: "09124445566",
        description: "تولیدکننده ذرت در خوزستان",
        imageSeed: "coworker-mehdi",
      },
    ],
  },
  {
    phone: "09120000002",
    firstName: "امیر",
    lastName: "کریمی",
    slug: "ghalat-dasht-talaei",
    displayName: "غلات دشت طلایی",
    description:
      "عمده‌فروشی غلات با شبکه تأمین در استان‌های مرکزی. تمرکز بر قراردادهای پایدار با کارخانه‌های خوراک دام.",
    addressLine: "شهرک صنعتی محمودآباد، انبار ۱۵",
    cityName: "اصفهان",
    latitude: "32.6546000",
    longitude: "51.6680000",
    trustLevel: 1,
    yearsOfExperience: 8,
    supplierRoles: ["TRADER", "WHOLESALE"],
    activityScopes: ["SELL", "LONG_TERM_CONTRACT"],
    interestTags: ["گندم", "جو", "ذرت"],
    offeredServices: ["فروش عمده", "قرارداد فصلی"],
    coverageNationwide: false,
    imageSeed: "supplier-talaei",
    products: [
      {
        title: "گندم ممتاز اصفهان",
        catalogSlug: "wheat",
        unit: "TON",
        capacityAmount: "150",
        capacityUnit: "TON",
        capacityPeriod: "MONTH",
        imageSeed: "product-wheat-isf",
      },
      {
        title: "جو خوراکی",
        catalogSlug: "barley",
        unit: "TON",
        capacityAmount: "100",
        capacityUnit: "TON",
        capacityPeriod: "MONTH",
        imageSeed: "product-barley-isf",
      },
    ],
    coworkers: [
      {
        name: "علی نوری",
        specialty: "گندم",
        imageSeed: "coworker-ali",
      },
    ],
  },
  {
    phone: "09120000003",
    firstName: "سارا",
    lastName: "نوری",
    slug: "nahade-yar-pars",
    displayName: "نهاده‌یار پارس",
    description:
      "تأمین کود، سم و بذر با امکان صادرات. نمایندگی رسمی چند برند معتبر داخلی.",
    addressLine: "بلوار زند، ساختمان تجاری پارس",
    cityName: "شیراز",
    latitude: "29.5918000",
    longitude: "52.5837000",
    trustLevel: 3,
    yearsOfExperience: 10,
    supplierRoles: ["TRADER", "EXPORTER"],
    activityScopes: ["SELL", "EXPORT"],
    interestTags: ["کود اوره", "بذر گندم", "سم علف‌کش"],
    offeredServices: ["صادرات", "مشاوره کوددهی", "ارسال بین‌المللی"],
    coverageExport: true,
    imageSeed: "supplier-pars",
    products: [
      {
        title: "کود اوره ۴۶٪",
        unit: "TON",
        capacityAmount: "80",
        capacityUnit: "TON",
        capacityPeriod: "MONTH",
        description: "کیسه ۵۰ کیلویی و فله — استاندارد صادراتی",
        imageSeed: "product-fertilizer",
      },
      {
        title: "بذر گندم پاییزه",
        unit: "TON",
        capacityAmount: "40",
        capacityUnit: "TON",
        capacityPeriod: "YEAR",
        imageSeed: "product-seed",
      },
      {
        title: "سم علف‌کش گلیفوسات",
        unit: "KG",
        capacityAmount: "5000",
        capacityUnit: "KG",
        capacityPeriod: "MONTH",
        imageSeed: "product-pesticide",
      },
    ],
    coworkers: [
      {
        name: "زهرا احمدی",
        specialty: "بذر و نهال",
        phone: "09127778899",
        imageSeed: "coworker-zahra",
      },
      {
        name: "محسن صادقی",
        specialty: "کود شیمیایی",
        imageSeed: "coworker-mohsen",
      },
    ],
  },
  {
    phone: "09120000004",
    firstName: "رضا",
    lastName: "حسینی",
    slug: "sabzijat-sabz-mazand",
    displayName: "صیفی‌جات سبز مازند",
    description:
      "تولید و تأمین صیفی‌جات گلخانه‌ای از مازندران. تحویل روزانه به بازارهای تهران و شمال.",
    addressLine: "جویبار، گلخانه‌های مرکزی",
    cityName: "بابل",
    latitude: "36.5510000",
    longitude: "52.6785000",
    trustLevel: 2,
    yearsOfExperience: 6,
    supplierRoles: ["FARMER"],
    activityScopes: ["SELL", "CONTINUOUS_SUPPLY"],
    interestTags: ["گوجه فرنگی", "خیار", "فلفل دلمه‌ای"],
    offeredServices: ["تحویل روزانه", "بسته‌بندی سفارشی"],
    imageSeed: "supplier-mazand",
    products: [
      {
        title: "گوجه فرنگی گلخانه‌ای",
        unit: "TON",
        capacityAmount: "60",
        capacityUnit: "TON",
        capacityPeriod: "MONTH",
        imageSeed: "product-tomato",
      },
      {
        title: "خیار درختی",
        unit: "TON",
        capacityAmount: "35",
        capacityUnit: "TON",
        capacityPeriod: "MONTH",
        imageSeed: "product-cucumber",
      },
    ],
    coworkers: [
      {
        name: "حسن جلالی",
        specialty: "گوجه و خیار",
        phone: "09126667788",
        imageSeed: "coworker-hasan",
      },
    ],
  },
];

const imageUrl = (seed: string) => `https://picsum.photos/seed/${seed}/640/480`;

async function resolveCity(cityName: string) {
  const [row] = await db
    .select({
      cityId: cities.id,
      provinceId: cities.provinceId,
      cityName: cities.name,
      provinceName: provinces.name,
    })
    .from(cities)
    .innerJoin(provinces, eq(cities.provinceId, provinces.id))
    .where(eq(cities.name, cityName))
    .limit(1);

  if (!row) {
    const [fallbackCity] = await db
      .select({ cityId: cities.id, provinceId: cities.provinceId })
      .from(cities)
      .limit(1);
    if (!fallbackCity) throw new Error("No cities found; run bun run db:seed first");
    return fallbackCity;
  }

  return { cityId: row.cityId, provinceId: row.provinceId };
}

async function ensureUser(phone: string, firstName: string, lastName: string, avatarSeed: string) {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.phone, phone), isNull(users.deletedAt)))
    .limit(1);

  const avatar = imageUrl(avatarSeed);

  if (existing) {
    await db
      .update(users)
      .set({ firstName, lastName, isVerified: true, status: "ACTIVE", avatar })
      .where(eq(users.id, existing.id));
    return existing.id;
  }

  const [result] = await db.insert(users).values({
    firstName,
    lastName,
    phone,
    avatar,
    isVerified: true,
    role: "SERVICE_PROVIDER",
    status: "ACTIVE",
  });
  return result.insertId;
}

async function ensureReviewer() {
  return ensureUser(REVIEWER_PHONE, "نازنین", "احمدی", "reviewer-nazanin");
}

async function ensureCatalogMap() {
  const rows = await db
    .select({ id: catalogProducts.id, slug: catalogProducts.slug })
    .from(catalogProducts);
  return new Map(rows.map((row) => [row.slug, row.id]));
}

async function ensureSupplierTypeId() {
  const [row] = await db
    .select({ id: businessTypes.id })
    .from(businessTypes)
    .where(eq(businessTypes.slug, "supplier"))
    .limit(1);
  if (!row) throw new Error("Missing supplier business type — run bun scripts/seed-business-foundation.ts");
  return row.id;
}

async function seedSupplier(seed: SupplierSeed, catalogMap: Map<string, number>, supplierTypeId: number) {
  const location = await resolveCity(seed.cityName);
  const userId = await ensureUser(seed.phone, seed.firstName, seed.lastName, seed.imageSeed);
  const logo = imageUrl(`${seed.imageSeed}-logo`);
  const cover = imageUrl(`${seed.imageSeed}-cover`);
  const gallery = [imageUrl(`${seed.imageSeed}-g1`), imageUrl(`${seed.imageSeed}-g2`), imageUrl(`${seed.imageSeed}-g3`)];

  let [application] = await db
    .select({ id: supplierApplications.id })
    .from(supplierApplications)
    .where(
      and(
        eq(supplierApplications.userId, userId),
        eq(supplierApplications.applicationCategory, "SUPPLIER"),
      ),
    )
    .limit(1);

  const appValues = {
    userId,
    status: "APPROVED" as const,
    applicationCategory: "SUPPLIER" as const,
    displayName: seed.displayName,
    description: seed.description,
    contactPhone: seed.phone,
    contactEmail: `${seed.phone.slice(-4)}@demo.local`,
    whatsappPhone: seed.phone,
    addressLine: seed.addressLine,
    latitude: seed.latitude,
    longitude: seed.longitude,
    provinceId: location.provinceId,
    cityId: location.cityId,
    supplierRoles: seed.supplierRoles,
    activityScopes: seed.activityScopes,
    interestTags: seed.interestTags,
    offeredServices: seed.offeredServices,
    coverageNationwide: seed.coverageNationwide ?? false,
    coverageExport: seed.coverageExport ?? false,
    coverageProvinceIds: seed.coverageNationwide || seed.coverageExport ? [] : [location.provinceId],
    coverageNotes: seed.coverageNationwide
      ? "ارسال به سراسر کشور"
      : seed.coverageExport
        ? "صادرات به کشورهای همسایه"
        : "پوشش استان و شهرهای مجاور",
    yearsOfExperience: seed.yearsOfExperience,
    documents: [],
    logoPath: logo,
    coverPath: cover,
    galleryPaths: gallery,
    termsAcceptedAt: new Date(),
    reviewedAt: new Date(),
  };

  if (application) {
    await db.update(supplierApplications).set(appValues).where(eq(supplierApplications.id, application.id));
  } else {
    const [result] = await db.insert(supplierApplications).values(appValues);
    application = { id: result.insertId };
  }

  let [business] = await db
    .select({ id: businessProfiles.id })
    .from(businessProfiles)
    .where(and(eq(businessProfiles.slug, seed.slug), isNull(businessProfiles.deletedAt)))
    .limit(1);

  const businessValues = {
    ownerUserId: userId,
    name: seed.displayName,
    slug: seed.slug,
    kind: "SUPPLIER" as const,
    description: seed.description,
    logoPath: logo,
    coverPath: cover,
    galleryPaths: gallery,
    contactPhone: seed.phone,
    contactEmail: `${seed.phone.slice(-4)}@demo.local`,
    whatsappPhone: seed.phone,
    addressLine: seed.addressLine,
    latitude: seed.latitude,
    longitude: seed.longitude,
    offeredServices: seed.offeredServices,
    yearsOfExperience: seed.yearsOfExperience,
    provinceId: location.provinceId,
    cityId: location.cityId,
    coverageNotes: appValues.coverageNotes,
    status: "ACTIVE" as const,
    trustLevel: seed.trustLevel,
    sourceApplicationId: application.id,
    publishedAt: new Date(),
    lastActiveAt: new Date(),
  };

  if (business) {
    await db.update(businessProfiles).set(businessValues).where(eq(businessProfiles.id, business.id));
  } else {
    const [result] = await db.insert(businessProfiles).values(businessValues);
    business = { id: result.insertId };
  }

  await db
    .update(supplierApplications)
    .set({ businessProfileId: business.id })
    .where(eq(supplierApplications.id, application.id));

  const supplierExtValues = {
    coverageNotes: appValues.coverageNotes,
    coverageProvinceIds: appValues.coverageProvinceIds,
    coverageNationwide: appValues.coverageNationwide,
    coverageExport: appValues.coverageExport,
    interestTags: seed.interestTags,
    offeredServices: seed.offeredServices,
    yearsOfExperience: seed.yearsOfExperience,
    supplierRoles: seed.supplierRoles,
    activityScopes: seed.activityScopes,
    whatsappPhone: seed.phone,
  };

  const [supplierExt] = await db
    .select({ businessId: businessSupplierProfiles.businessId })
    .from(businessSupplierProfiles)
    .where(eq(businessSupplierProfiles.businessId, business.id))
    .limit(1);

  if (supplierExt) {
    await db
      .update(businessSupplierProfiles)
      .set(supplierExtValues)
      .where(eq(businessSupplierProfiles.businessId, business.id));
  } else {
    await db.insert(businessSupplierProfiles).values({
      businessId: business.id,
      ...supplierExtValues,
      specialtyProfile: null,
      specialtyDocuments: [],
    });
  }

  const [membership] = await db
    .select({ businessId: businessTypeMembers.businessId })
    .from(businessTypeMembers)
    .where(
      and(
        eq(businessTypeMembers.businessId, business.id),
        eq(businessTypeMembers.typeId, supplierTypeId),
      ),
    )
    .limit(1);

  if (!membership) {
    await db.insert(businessTypeMembers).values({ businessId: business.id, typeId: supplierTypeId });
  }

  for (const [index, product] of seed.products.entries()) {
    const [existing] = await db
      .select({ id: supplierProducts.id })
      .from(supplierProducts)
      .where(
        and(
          eq(supplierProducts.businessId, business.id),
          eq(supplierProducts.title, product.title),
          isNull(supplierProducts.deletedAt),
        ),
      )
      .limit(1);

    let productId: number;
    const productValues = {
      businessId: business.id,
      catalogProductId: product.catalogSlug ? catalogMap.get(product.catalogSlug) ?? null : null,
      title: product.title,
      description: product.description ?? `${product.title} — آماده تأمین`,
      unit: product.unit ?? "TON",
      capacityAmount: product.capacityAmount ?? null,
      capacityUnit: product.capacityUnit ?? null,
      capacityPeriod: product.capacityPeriod ?? null,
      status: "ACTIVE" as const,
      publishedAt: new Date(Date.now() - (index + 1) * 86_400_000),
    };

    if (existing) {
      productId = existing.id;
      await db.update(supplierProducts).set(productValues).where(eq(supplierProducts.id, productId));
    } else {
      const [result] = await db.insert(supplierProducts).values(productValues);
      productId = result.insertId;
    }

    const [media] = await db
      .select({ id: supplierProductMedia.id })
      .from(supplierProductMedia)
      .where(
        and(
          eq(supplierProductMedia.supplierProductId, productId),
          isNull(supplierProductMedia.deletedAt),
        ),
      )
      .limit(1);

    if (!media) {
      await db.insert(supplierProductMedia).values({
        supplierProductId: productId,
        filePath: imageUrl(product.imageSeed),
        mediaKind: "IMAGE",
        sortOrder: 0,
      });
    }
  }

  for (const [index, coworker] of seed.coworkers.entries()) {
    const [existing] = await db
      .select({ id: businessCoworkers.id })
      .from(businessCoworkers)
      .where(
        and(
          eq(businessCoworkers.businessId, business.id),
          eq(businessCoworkers.name, coworker.name),
          isNull(businessCoworkers.deletedAt),
        ),
      )
      .limit(1);

    const coworkerValues = {
      businessId: business.id,
      name: coworker.name,
      phone: coworker.phone ?? null,
      specialty: coworker.specialty,
      description: coworker.description ?? null,
      avatarPath: imageUrl(coworker.imageSeed),
      displayOrder: index,
    };

    if (existing) {
      await db.update(businessCoworkers).set(coworkerValues).where(eq(businessCoworkers.id, existing.id));
    } else {
      await db.insert(businessCoworkers).values(coworkerValues);
    }
  }

  console.log(`✓ ${seed.displayName} → /businesses/${seed.slug} (${seed.products.length} products)`);
  return business.id;
}

async function seedReviews(businessIds: number[], reviewerId: number) {
  const reviewBodies = [
    { score: 5, body: "کیفیت محصول عالی بود و بار سر موعد رسید. حتماً دوباره همکاری می‌کنیم." },
    { score: 4, body: "قیمت منصفانه و برخورد حرفه‌ای. فقط زمان بارگیری کمی طول کشید." },
    { score: 5, body: "تأمین‌کننده قابل اعتماد با پاسخگویی سریع. پیشنهاد می‌کنم." },
    { score: 5, body: "محصولات تازه و بسته‌بندی مرتب. از همکاری راضی‌ام." },
  ];

  for (const [index, businessId] of businessIds.entries()) {
    const review = reviewBodies[index % reviewBodies.length];
    const [existing] = await db
      .select({ id: listingReviews.id })
      .from(listingReviews)
      .where(
        and(
          eq(listingReviews.entityType, "BUSINESS"),
          eq(listingReviews.entityId, businessId),
          eq(listingReviews.userId, reviewerId),
          isNull(listingReviews.deletedAt),
        ),
      )
      .limit(1);

    if (existing) continue;

    await db.insert(listingReviews).values({
      entityType: "BUSINESS",
      entityId: businessId,
      userId: reviewerId,
      score: review.score,
      body: review.body,
      approvalStatus: "APPROVED",
    });
  }
  console.log(`✓ inserted business reviews by reviewer #${reviewerId}`);
}

async function main() {
  console.log("Seeding supplier showcase…\n");

  const catalogMap = await ensureCatalogMap();
  if (catalogMap.size === 0) {
    console.log("No catalog products — running minimal upsert…");
    for (const row of [
      { slug: "wheat", name: "گندم", defaultUnit: "TON" as const, sortOrder: 1 },
      { slug: "barley", name: "جو", defaultUnit: "TON" as const, sortOrder: 2 },
      { slug: "corn", name: "ذرت", defaultUnit: "TON" as const, sortOrder: 3 },
    ]) {
      const [existing] = await db
        .select({ id: catalogProducts.id })
        .from(catalogProducts)
        .where(eq(catalogProducts.slug, row.slug))
        .limit(1);
      if (!existing) {
        const [result] = await db.insert(catalogProducts).values({
          slug: row.slug,
          name: row.name,
          defaultUnit: row.defaultUnit,
          sortOrder: row.sortOrder,
          isActive: true,
        });
        catalogMap.set(row.slug, result.insertId);
      } else {
        catalogMap.set(row.slug, existing.id);
      }
    }
  }

  const supplierTypeId = await ensureSupplierTypeId();
  const businessIds: number[] = [];

  for (const seed of SUPPLIERS) {
    const businessId = await seedSupplier(seed, catalogMap, supplierTypeId);
    businessIds.push(businessId);
  }

  const reviewerId = await ensureReviewer();
  await seedReviews(businessIds, reviewerId);

  console.log("\nDone! Open these in the client:");
  console.log("  /suppliers");
  for (const seed of SUPPLIERS) {
    console.log(`  /businesses/${seed.slug}`);
  }

  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
