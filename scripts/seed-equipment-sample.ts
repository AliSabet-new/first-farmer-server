/**
 * Idempotent demo seed for drone/combine service providers and map offerings.
 *
 * Run: bun scripts/seed-equipment-sample.ts
 */
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import {
  businessEquipmentOfferings,
  businessProfiles,
  businessTypeMembers,
  businessTypes,
  cities,
  provinces,
  supplierApplications,
  users,
} from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { mode: "default" });

const PROVIDERS = [
  {
    phone: "09120000111",
    firstName: "علی",
    lastName: "رضایی",
    businessName: "پرواز سبز البرز",
    slug: "demo-drone-alborz",
    kind: "DRONE" as const,
    title: "پهپاد سم‌پاش ۳۰ لیتری",
    latitude: "35.7219000",
    longitude: "51.3347000",
    priceRate: "1800000",
    description: "خدمات سم‌پاشی، بذرپاشی و پایش مزارع با اپراتور دارای گواهی.",
    imagePath:
      "public/classified-listings/upload-chatgpt-image-jul-12,-2026,-08_57_44-am-1784029516359-zgd97h.webp",
  },
  {
    phone: "09120000112",
    firstName: "مهدی",
    lastName: "کاظمی",
    businessName: "پهپاد مزرعه تهران",
    slug: "demo-drone-tehran",
    kind: "DRONE" as const,
    title: "درون پایش و نقشه‌برداری",
    latitude: "35.6038000",
    longitude: "51.1279000",
    priceRate: "1450000",
    description: "پایش سلامت گیاه، نقشه‌برداری و سم‌پاشی دقیق برای مزارع کوچک و بزرگ.",
    imagePath:
      "public/classified-listings/upload-whatsapp-image-2026-06-20-at-11.02.33-1783572556808-1ad98i.webp",
  },
  {
    phone: "09120000113",
    firstName: "حسن",
    lastName: "احمدی",
    businessName: "برداشت طلایی قزوین",
    slug: "demo-combine-qazvin",
    kind: "COMBINE" as const,
    title: "کمباین جان‌دیر با راننده",
    latitude: "36.2688000",
    longitude: "50.0041000",
    priceRate: "5200000",
    description: "برداشت گندم و جو با کمباین سرویس‌شده و راننده باتجربه.",
    imagePath:
      "public/classified-listings/upload-whatsapp-image-2026-06-20-at-11.13.59-(2)-1783572556792-etoxhd.webp",
  },
  {
    phone: "09120000114",
    firstName: "رضا",
    lastName: "مرادی",
    businessName: "کمباین دشت مرکزی",
    slug: "demo-combine-markazi",
    kind: "COMBINE" as const,
    title: "کمباین نیوهلند اجاره‌ای",
    latitude: "35.0213000",
    longitude: "50.3566000",
    priceRate: "4600000",
    description: "اجاره روزانه و خدمت برداشت غلات با امکان اعزام اپراتور.",
    imagePath:
      "public/classified-listings/upload-whatsapp-image-2026-06-20-at-11.13.59-1783572710954-hpx5rp.webp",
  },
] as const;

async function main() {
  const [supplierType] = await db
    .select({ id: businessTypes.id })
    .from(businessTypes)
    .where(eq(businessTypes.slug, "supplier"))
    .limit(1);
  if (!supplierType) throw new Error("Missing supplier business type; run db:seed:business first");

  const locationRows = await db
    .select({ cityId: cities.id, provinceId: provinces.id })
    .from(cities)
    .innerJoin(provinces, eq(cities.provinceId, provinces.id))
    .where(and(eq(cities.isActive, true), eq(provinces.isActive, true)))
    .limit(PROVIDERS.length);
  if (!locationRows.length) throw new Error("No active cities found; run the reference seed first");

  for (const [index, provider] of PROVIDERS.entries()) {
    const location = locationRows[index % locationRows.length]!;

    let [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, provider.phone))
      .limit(1);

    if (!user) {
      const [result] = await db.insert(users).values({
        firstName: provider.firstName,
        lastName: provider.lastName,
        phone: provider.phone,
        isVerified: true,
        role: "SERVICE_PROVIDER",
        status: "ACTIVE",
      });
      user = { id: result.insertId };
    } else {
      await db
        .update(users)
        .set({ isVerified: true, role: "SERVICE_PROVIDER", status: "ACTIVE" })
        .where(eq(users.id, user.id));
    }

    let [application] = await db
      .select({ id: supplierApplications.id })
      .from(supplierApplications)
      .where(eq(supplierApplications.userId, user.id))
      .limit(1);

    if (!application) {
      const [result] = await db.insert(supplierApplications).values({
        userId: user.id,
        status: "APPROVED",
        displayName: provider.businessName,
        description: provider.description,
        contactPhone: provider.phone,
        provinceId: location.provinceId,
        cityId: location.cityId,
        latitude: provider.latitude,
        longitude: provider.longitude,
        serviceRadiusKm: "120",
        operatingHours: "همه‌روزه از ۷ تا ۱۹",
        offeredServices:
          provider.kind === "DRONE"
            ? ["سم‌پاشی", "بذرپاشی", "پایش مزرعه"]
            : ["برداشت غلات", "اجاره کمباین"],
        yearsOfExperience: provider.kind === "DRONE" ? 4 : 12,
        licensesNotes: "مدارک و گواهی‌های اپراتور تأیید شده",
        insuranceNotes: "دارای بیمه مسئولیت خدمات",
        equipmentCapabilities: [provider.kind],
        interestTags: provider.kind === "DRONE" ? ["پهپاد", "سم‌پاشی"] : ["کمباین", "برداشت"],
        documents: [],
        reviewedAt: new Date(),
      });
      application = { id: result.insertId };
    }

    let [business] = await db
      .select({ id: businessProfiles.id })
      .from(businessProfiles)
      .where(eq(businessProfiles.slug, provider.slug))
      .limit(1);

    if (!business) {
      const [result] = await db.insert(businessProfiles).values({
        ownerUserId: user.id,
        name: provider.businessName,
        slug: provider.slug,
        description: provider.description,
        contactPhone: provider.phone,
        provinceId: location.provinceId,
        cityId: location.cityId,
        latitude: provider.latitude,
        longitude: provider.longitude,
        serviceRadiusKm: "120",
        operatingHours: "همه‌روزه از ۷ تا ۱۹",
        offeredServices:
          provider.kind === "DRONE"
            ? ["سم‌پاشی", "بذرپاشی", "پایش مزرعه"]
            : ["برداشت غلات", "اجاره کمباین"],
        yearsOfExperience: provider.kind === "DRONE" ? 4 : 12,
        licensesNotes: "گواهی اپراتور تأیید شده",
        insuranceNotes: "دارای بیمه مسئولیت",
        equipmentCapabilities: [provider.kind],
        coverageNotes: "اعزام در شعاع ۱۲۰ کیلومتر",
        status: "ACTIVE",
        sourceApplicationId: application.id,
      });
      business = { id: result.insertId };
    }

    await db
      .update(supplierApplications)
      .set({ businessProfileId: business.id })
      .where(eq(supplierApplications.id, application.id));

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
      await db
        .insert(businessTypeMembers)
        .values({ businessId: business.id, typeId: supplierType.id });
    }

    const [offering] = await db
      .select({ id: businessEquipmentOfferings.id })
      .from(businessEquipmentOfferings)
      .where(
        and(
          eq(businessEquipmentOfferings.businessId, business.id),
          eq(businessEquipmentOfferings.title, provider.title),
          isNull(businessEquipmentOfferings.deletedAt),
        ),
      )
      .limit(1);

    const common = {
      businessId: business.id,
      equipmentKind: provider.kind,
      title: provider.title,
      description: provider.description,
      modes: ["SERVICE", "RENTAL"] as Array<"SERVICE" | "RENTAL">,
      latitude: provider.latitude,
      longitude: provider.longitude,
      provinceId: location.provinceId,
      cityId: location.cityId,
      serviceRadiusKm: "120",
      pricingBasis: provider.kind === "DRONE" ? ("PER_HECTARE" as const) : ("PER_DAY" as const),
      priceRate: provider.priceRate,
      includesOperator: true,
      isAvailable: true,
      status: "ACTIVE" as const,
      images: [{ path: provider.imagePath, originalName: "demo-equipment.webp", mimeType: "image/webp" }],
    };

    if (offering) {
      await db
        .update(businessEquipmentOfferings)
        .set({ ...common, deletedAt: null })
        .where(eq(businessEquipmentOfferings.id, offering.id));
    } else {
      await db.insert(businessEquipmentOfferings).values({
        ...common,
        brand: provider.kind === "DRONE" ? "DJI Agras" : index === 2 ? "John Deere" : "New Holland",
        model: provider.kind === "DRONE" ? (index === 0 ? "T30" : "Mavic 3M") : "TC5.30",
        manufactureYear: provider.kind === "DRONE" ? 2024 : 2021,
        droneFlightHours: provider.kind === "DRONE" ? 320 : null,
        payloadKg: provider.kind === "DRONE" ? 30 : null,
        tankCapacityL: provider.kind === "DRONE" ? "30" : null,
        coverageHectaresPerHour: provider.kind === "DRONE" ? "12" : null,
        operationTypes:
          provider.kind === "DRONE" ? ["SPRAYING", "MONITORING", "MAPPING"] : [],
        certificationNotes: "اپراتور دارای گواهی و بیمه مسئولیت",
        operatingHours: provider.kind === "COMBINE" ? 1850 : null,
        horsepower: provider.kind === "COMBINE" ? 220 : null,
        headerWidthM: provider.kind === "COMBINE" ? "5.40" : null,
        supportedCrops: provider.kind === "COMBINE" ? ["گندم", "جو", "کلزا"] : [],
        grainCapacityKg: provider.kind === "COMBINE" ? 6500 : null,
      });
    }

    console.log(`seeded ${provider.kind.toLowerCase()} provider: ${provider.businessName}`);
  }

  console.log(`Equipment sample seed complete (${PROVIDERS.length} providers).`);
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
