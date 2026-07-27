/**
 * Idempotent demo seed for supplier apply / admin review fixtures.
 * Creates users + applications across PENDING / REJECTED / CHANGES_REQUESTED
 * (and one DRONE pending) with the redesigned apply fields.
 *
 * Prerequisites: bun run db:seed (provinces/cities)
 * Run: bun scripts/seed-supplier-applications-sample.ts
 */
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { cities, provinces, supplierApplications, users } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { mode: "default" });

type AppSeed = {
  phone: string;
  firstName: string;
  lastName: string;
  status: "PENDING" | "REJECTED" | "CHANGES_REQUESTED";
  applicationCategory: "SUPPLIER" | "DRONE" | "COMBINE";
  displayName: string;
  description: string;
  supplierRoles: Array<"FARMER" | "TRADER" | "WHOLESALE" | "TRADING_COMPANY" | "COLD_STORAGE" | "EXPORTER" | "BROKER" | "OTHER">;
  activityScopes: Array<
    | "BUY"
    | "SELL"
    | "EXPORT"
    | "IMPORT"
    | "CONTINUOUS_SUPPLY"
    | "LONG_TERM_CONTRACT"
    | "CASH_PURCHASE"
    | "CREDIT_PURCHASE"
  >;
  interestTags: string[];
  coverageNationwide?: boolean;
  coverageExport?: boolean;
  capacityAmount?: string;
  capacityUnit?: "KG" | "TON";
  capacityPeriod?: "DAY" | "WEEK" | "MONTH" | "YEAR";
  capacityNotes?: string;
  coverageNotes?: string;
  yearsOfExperience?: number;
  rejectReason?: string;
  equipmentCapabilities?: Array<"DRONE" | "COMBINE">;
  offeredServices?: string[];
};

const APPS: AppSeed[] = [
  {
    phone: "09121110001",
    firstName: "امیر",
    lastName: "کریمی",
    status: "PENDING",
    applicationCategory: "SUPPLIER",
    displayName: "غلات دشت طلایی",
    description: "تأمین و فروش عمده گندم، جو و ذرت برای کارخانه‌های خوراک دام.",
    supplierRoles: ["FARMER", "WHOLESALE"],
    activityScopes: ["SELL", "CONTINUOUS_SUPPLY"],
    interestTags: ["گندم", "جو", "ذرت"],
    coverageNationwide: true,
    capacityAmount: "200",
    capacityUnit: "TON",
    capacityPeriod: "MONTH",
    capacityNotes: "ظرفیت ماهانه تا ۲۰۰ تن غلات",
    coverageNotes: "ارسال به سراسر کشور",
    yearsOfExperience: 8,
  },
  {
    phone: "09121110002",
    firstName: "سارا",
    lastName: "نوری",
    status: "PENDING",
    applicationCategory: "SUPPLIER",
    displayName: "نهاده‌یار پارس",
    description: "عمده‌فروشی کود، سم و بذر با امکان صادرات به کشورهای همسایه.",
    supplierRoles: ["TRADER", "EXPORTER"],
    activityScopes: ["SELL", "EXPORT"],
    interestTags: ["کود اوره", "بذر گندم", "سم علف‌کش"],
    coverageExport: true,
    capacityAmount: "50",
    capacityUnit: "TON",
    capacityPeriod: "MONTH",
    yearsOfExperience: 5,
  },
  {
    phone: "09121110003",
    firstName: "رضا",
    lastName: "حسینی",
    status: "REJECTED",
    applicationCategory: "SUPPLIER",
    displayName: "سبزکشت البرز",
    description: "تأمین محصولات گلخانه‌ای.",
    supplierRoles: ["FARMER"],
    activityScopes: ["SELL"],
    interestTags: ["خیار گلخانه‌ای", "گوجه"],
    coverageNationwide: false,
    yearsOfExperience: 2,
    rejectReason: "مدارک هویتی و مجوز کسب ناقص است. لطفاً پس از تکمیل مدارک مجدداً اقدام کنید.",
  },
  {
    phone: "09121110004",
    firstName: "مریم",
    lastName: "جعفری",
    status: "CHANGES_REQUESTED",
    applicationCategory: "SUPPLIER",
    displayName: "سردخانه البرز",
    description: "انبارداری سردخانه‌ای و عمده‌فروشی میوه.",
    supplierRoles: ["COLD_STORAGE", "WHOLESALE"],
    activityScopes: ["BUY", "SELL"],
    interestTags: ["سیب", "پرتقال", "کیوی"],
    coverageNationwide: false,
    capacityAmount: "80",
    capacityUnit: "TON",
    capacityPeriod: "MONTH",
    yearsOfExperience: 12,
    rejectReason: "لطفاً ظرفیت سردخانه و استان‌های تحت پوشش را دقیق‌تر مشخص کنید.",
  },
  {
    phone: "09121110005",
    firstName: "کاوه",
    lastName: "مرادی",
    status: "PENDING",
    applicationCategory: "DRONE",
    displayName: "پهپاد مزرعه البرز",
    description: "خدمات سم‌پاشی و پایش هوایی مزارع.",
    supplierRoles: ["OTHER"],
    activityScopes: ["SELL"],
    interestTags: ["سم‌پاشی", "پایش مزرعه"],
    coverageNationwide: false,
    equipmentCapabilities: ["DRONE"],
    offeredServices: ["سم‌پاشی", "بذرپاشی", "نقشه‌برداری"],
    yearsOfExperience: 3,
  },
];

async function ensureUser(app: AppSeed) {
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.phone, app.phone), isNull(users.deletedAt)))
    .limit(1);

  if (existing) {
    await db
      .update(users)
      .set({
        firstName: app.firstName,
        lastName: app.lastName,
        isVerified: true,
        status: "ACTIVE",
      })
      .where(eq(users.id, existing.id));
    return existing.id;
  }

  const [result] = await db.insert(users).values({
    firstName: app.firstName,
    lastName: app.lastName,
    phone: app.phone,
    isVerified: true,
    role: "CUSTOMER",
    status: "ACTIVE",
  });
  console.log(`inserted user ${app.phone} #${result.insertId}`);
  return result.insertId;
}

async function main() {
  const [province] = await db.select({ id: provinces.id }).from(provinces).limit(1);
  if (!province) throw new Error("No provinces found; run bun run db:seed first");

  const provinceRows = await db.select({ id: provinces.id }).from(provinces).limit(5);
  const coverageProvinceIds = provinceRows.map((p) => p.id);

  const [city] = await db
    .select({ id: cities.id })
    .from(cities)
    .where(eq(cities.provinceId, province.id))
    .limit(1);
  if (!city) throw new Error("No cities found for first province; run bun run db:seed first");

  const termsAcceptedAt = new Date();

  for (const app of APPS) {
    const userId = await ensureUser(app);

    const [existing] = await db
      .select({ id: supplierApplications.id })
      .from(supplierApplications)
      .where(
        and(
          eq(supplierApplications.userId, userId),
          eq(supplierApplications.applicationCategory, app.applicationCategory),
        ),
      )
      .limit(1);

    const useProvinceCoverage = !app.coverageNationwide && !app.coverageExport;
    const values = {
      userId,
      status: app.status,
      applicationCategory: app.applicationCategory,
      displayName: app.displayName,
      description: app.description,
      contactPhone: app.phone,
      contactEmail: `${app.phone.slice(-4)}@example.com`,
      whatsappPhone: app.phone,
      addressLine: "خیابان کشاورزی، پلاک ۱۲",
      provinceId: province.id,
      cityId: city.id,
      supplierRoles: app.supplierRoles,
      activityScopes: app.activityScopes,
      interestTags: app.interestTags,
      coverageNationwide: app.coverageNationwide ?? false,
      coverageExport: app.coverageExport ?? false,
      coverageProvinceIds: useProvinceCoverage ? coverageProvinceIds.slice(0, 3) : [],
      coverageNotes: app.coverageNotes ?? null,
      capacityAmount: app.capacityAmount ?? null,
      capacityUnit: app.capacityUnit ?? null,
      capacityPeriod: app.capacityPeriod ?? null,
      capacityNotes: app.capacityNotes ?? null,
      yearsOfExperience: app.yearsOfExperience ?? null,
      equipmentCapabilities: app.equipmentCapabilities ?? [],
      offeredServices: app.offeredServices ?? [],
      documents: [],
      termsAcceptedAt,
      rejectReason: app.rejectReason ?? null,
      reviewedAt: app.status === "PENDING" ? null : new Date(),
    };

    if (existing) {
      await db.update(supplierApplications).set(values).where(eq(supplierApplications.id, existing.id));
      console.log(`updated ${app.status} ${app.applicationCategory} application #${existing.id} («${app.displayName}»)`);
    } else {
      const [result] = await db.insert(supplierApplications).values(values);
      console.log(`inserted ${app.status} ${app.applicationCategory} application #${result.insertId} («${app.displayName}»)`);
    }
  }

  console.log("Supplier application samples ready (admin: /admin/supplier-applications)");
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
