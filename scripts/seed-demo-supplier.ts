/**
 * Seeds one demo verified supplier with products, reviews, and interest tags
 * so the public supplier profile (/businesses/:slug) can be previewed locally.
 *
 * Run: bun scripts/seed-demo-supplier.ts
 */
import { and, eq, isNull, ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import {
  businessProfiles,
  businessTypeMembers,
  businessTypes,
  categories,
  cities,
  listingReviews,
  ownerProductRegistrationMedia,
  ownerProductRegistrations,
  provinces,
  supplierApplications,
  users,
} from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { mode: "default" });

const SUPPLIER_PHONE = "09120000001";
const BUSINESS_SLUG = "demo-supplier";

async function main() {
  // 1. Demo supplier user
  let [supplierUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.phone, SUPPLIER_PHONE))
    .limit(1);

  if (!supplierUser) {
    const [result] = await db.insert(users).values({
      firstName: "حسین",
      lastName: "محمدی",
      phone: SUPPLIER_PHONE,
      isVerified: true,
      role: "CUSTOMER",
      status: "ACTIVE",
    });
    supplierUser = { id: result.insertId };
    console.log(`inserted demo supplier user #${supplierUser.id}`);
  } else {
    await db.update(users).set({ isVerified: true }).where(eq(users.id, supplierUser.id));
    console.log(`reusing demo supplier user #${supplierUser.id}`);
  }

  // Location (first province/city available)
  const [province] = await db.select({ id: provinces.id }).from(provinces).limit(1);
  const [city] = province
    ? await db
        .select({ id: cities.id })
        .from(cities)
        .where(eq(cities.provinceId, province.id))
        .limit(1)
    : [undefined];

  // 2. Supplier application (source of interest tags)
  let [application] = await db
    .select({ id: supplierApplications.id })
    .from(supplierApplications)
    .where(eq(supplierApplications.userId, supplierUser.id))
    .limit(1);

  if (!application) {
    const [result] = await db.insert(supplierApplications).values({
      userId: supplierUser.id,
      status: "APPROVED",
      displayName: "تأمین گستر سبز",
      description: "تأمین‌کننده محصولات کشاورزی",
      contactPhone: SUPPLIER_PHONE,
      provinceId: province?.id ?? null,
      cityId: city?.id ?? null,
      interestTags: ["گندم", "جو", "ذرت علوفه‌ای", "کود و نهاده"],
      documents: [],
      reviewedAt: new Date(),
    });
    application = { id: result.insertId };
    console.log(`inserted demo application #${application.id}`);
  }

  // 3. Business profile + supplier type membership
  let [business] = await db
    .select({ id: businessProfiles.id })
    .from(businessProfiles)
    .where(eq(businessProfiles.slug, BUSINESS_SLUG))
    .limit(1);

  if (!business) {
    const [result] = await db.insert(businessProfiles).values({
      ownerUserId: supplierUser.id,
      name: "تأمین گستر سبز",
      slug: BUSINESS_SLUG,
      description:
        "بیش از ۱۰ سال سابقه تأمین غلات و نهاده‌های کشاورزی برای دامداری‌ها و کارخانه‌های خوراک. ارسال به سراسر کشور با تضمین کیفیت و قیمت رقابتی.",
      contactPhone: SUPPLIER_PHONE,
      provinceId: province?.id ?? null,
      cityId: city?.id ?? null,
      capacityNotes: "ظرفیت تأمین ماهانه تا ۵۰۰ تن غلات و ۲۰۰ تن نهاده",
      coverageNotes: "ارسال به تمام استان‌ها؛ تحویل حضوری در استان‌های مرکزی",
      status: "ACTIVE",
      sourceApplicationId: application.id,
    });
    business = { id: result.insertId };
    console.log(`inserted demo business #${business.id}`);
  }

  // Ensure public profile has sample gallery images (reuse any existing uploaded asset)
  const [sampleMedia] = await db
    .select({ filePath: ownerProductRegistrationMedia.filePath })
    .from(ownerProductRegistrationMedia)
    .where(isNull(ownerProductRegistrationMedia.deletedAt))
    .limit(1);
  const sampleImage =
    sampleMedia?.filePath ??
    "public/owner-products/upload-whatsapp-image-2026-07-15-at-12.08.50-1784110286315-m8xe92.webp";

  const [bizRow] = await db
    .select({
      id: businessProfiles.id,
      galleryPaths: businessProfiles.galleryPaths,
      coverPath: businessProfiles.coverPath,
      logoPath: businessProfiles.logoPath,
    })
    .from(businessProfiles)
    .where(eq(businessProfiles.id, business.id))
    .limit(1);

  const existingGallery = Array.isArray(bizRow?.galleryPaths) ? (bizRow.galleryPaths as string[]) : [];
  if (existingGallery.length === 0 || !bizRow?.coverPath) {
    await db
      .update(businessProfiles)
      .set({
        logoPath: bizRow?.logoPath || sampleImage,
        coverPath: bizRow?.coverPath || sampleImage,
        galleryPaths:
          existingGallery.length > 0
            ? existingGallery
            : [sampleImage, sampleImage, sampleImage],
      })
      .where(eq(businessProfiles.id, business.id));
    console.log(`updated demo business media (gallery/cover) #${business.id}`);
  }

  await db
    .update(supplierApplications)
    .set({ businessProfileId: business.id })
    .where(eq(supplierApplications.id, application.id));

  const [supplierType] = await db
    .select({ id: businessTypes.id })
    .from(businessTypes)
    .where(eq(businessTypes.slug, "supplier"))
    .limit(1);
  if (!supplierType) throw new Error("Run seed-business-foundation.ts first (missing supplier type)");

  const [membership] = await db
    .select({ businessId: businessTypeMembers.businessId })
    .from(businessTypeMembers)
    .where(
      and(
        eq(businessTypeMembers.businessId, business.id),
        eq(businessTypeMembers.typeId, supplierType.id),
      ),
    )
    .limit(1);
  if (!membership) {
    await db.insert(businessTypeMembers).values({ businessId: business.id, typeId: supplierType.id });
    console.log("linked business to supplier type");
  }

  // Resolve OWNER_PRODUCT categories (feed requires cover images + useful category)
  const resolveCategoryId = async (slug: string) => {
    const [row] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.slug, slug), eq(categories.domain, "OWNER_PRODUCT")))
      .limit(1);
    return row?.id ?? null;
  };

  const wheatBarleyCategoryId = await resolveCategoryId("seed-cls-wheat-barley");
  const cornCategoryId = await resolveCategoryId("seed-cls-corn");
  const fertilizerCategoryId = await resolveCategoryId("seed-cls-fertilizer");

  const coverPath = sampleImage;

  // 4. Demo products
  const demoProducts = [
    {
      title: "گندم درجه یک",
      price: "18500000",
      views: 320,
      categoryId: wheatBarleyCategoryId,
    },
    {
      title: "جو دامی",
      price: "14200000",
      views: 210,
      categoryId: wheatBarleyCategoryId,
    },
    {
      title: "ذرت علوفه‌ای",
      price: "12800000",
      views: 145,
      categoryId: cornCategoryId,
    },
    {
      title: "کود اوره کیسه ۵۰ کیلویی",
      price: "890000",
      views: 98,
      categoryId: fertilizerCategoryId,
    },
  ];

  const productIds: number[] = [];
  for (const [index, product] of demoProducts.entries()) {
    const [existing] = await db
      .select({ id: ownerProductRegistrations.id })
      .from(ownerProductRegistrations)
      .where(
        and(
          eq(ownerProductRegistrations.businessId, business.id),
          eq(ownerProductRegistrations.title, product.title),
          isNull(ownerProductRegistrations.deletedAt),
        ),
      )
      .limit(1);

    let productId: number;
    if (existing) {
      productId = existing.id;
      await db
        .update(ownerProductRegistrations)
        .set({
          categoryId: product.categoryId,
          status: "ACTIVE",
          approvalStatus: "APPROVED",
          publishedAt: new Date(Date.now() - (index + 1) * 24 * 60 * 60 * 1000),
        })
        .where(eq(ownerProductRegistrations.id, productId));
      console.log(`updated demo product «${product.title}» #${productId}`);
    } else {
      const [result] = await db.insert(ownerProductRegistrations).values({
        userId: supplierUser.id,
        businessId: business.id,
        categoryId: product.categoryId,
        cityId: city?.id ?? null,
        title: product.title,
        description: `${product.title} با کیفیت تضمینی، آماده تحویل.`,
        phone: SUPPLIER_PHONE,
        orderCode: `DEMO${String(business.id).padStart(3, "0")}${index}${Date.now() % 10000}`,
        price: product.price,
        viewCount: product.views,
        status: "ACTIVE",
        approvalStatus: "APPROVED",
        publishedAt: new Date(Date.now() - (index + 1) * 24 * 60 * 60 * 1000),
      });
      productId = result.insertId;
      console.log(`inserted demo product «${product.title}» #${productId}`);
    }

    productIds.push(productId);

    const [existingMedia] = await db
      .select({ id: ownerProductRegistrationMedia.id })
      .from(ownerProductRegistrationMedia)
      .where(
        and(
          eq(ownerProductRegistrationMedia.registrationId, productId),
          isNull(ownerProductRegistrationMedia.deletedAt),
        ),
      )
      .limit(1);

    if (!existingMedia) {
      await db.insert(ownerProductRegistrationMedia).values({
        registrationId: productId,
        filePath: coverPath,
        mediaKind: "IMAGE",
        sortOrder: 0,
      });
      console.log(`attached cover image to product #${productId}`);
    }
  }

  // 5. Demo buyer reviews on the first products (from any other existing user)
  const [reviewer] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(ne(users.id, supplierUser.id), isNull(users.deletedAt)))
    .limit(1);

  if (reviewer) {
    const demoReviews = [
      { productIdx: 0, score: 5, body: "کیفیت گندم عالی بود و بار سر موقع رسید. حتماً دوباره خرید می‌کنم." },
      { productIdx: 1, score: 4, body: "جنس خوب و قیمت منصفانه. هماهنگی ارسال کمی طول کشید ولی در مجموع راضی‌ام." },
      { productIdx: 2, score: 5, body: "برخورد حرفه‌ای و پاسخگویی سریع. ذرت علوفه‌ای تازه و مرغوب بود." },
    ];

    for (const review of demoReviews) {
      const productId = productIds[review.productIdx];
      if (!productId) continue;

      const [existing] = await db
        .select({ id: listingReviews.id })
        .from(listingReviews)
        .where(
          and(
            eq(listingReviews.entityType, "OWNER_PRODUCT"),
            eq(listingReviews.entityId, productId),
            eq(listingReviews.userId, reviewer.id),
            isNull(listingReviews.deletedAt),
          ),
        )
        .limit(1);
      if (existing) continue;

      await db.insert(listingReviews).values({
        entityType: "OWNER_PRODUCT",
        entityId: productId,
        userId: reviewer.id,
        score: review.score,
        body: review.body,
        approvalStatus: "APPROVED",
      });
      console.log(`inserted demo review on product #${productId}`);
    }
  } else {
    console.log("no other user found to author demo reviews; skipping reviews");
  }

  console.log(`Demo supplier ready: /businesses/${BUSINESS_SLUG}`);
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
