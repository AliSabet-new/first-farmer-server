/**
 * Online (BUY_LINK) inputs store with rich listing cards for UI preview.
 * Safe to re-run: deletes its own slug first.
 *
 * URL: /inputs-suppliers/seed-online-inputs
 */
import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

const SLUG = "seed-online-inputs";
const MARKER = "seed-online-store-listings";

const IMAGES = [
  "public/business-listings/upload-images-1787999999312-47qszv.webp",
  "public/business-listings/upload-images-1788000005848-si4rs3.webp",
  "public/business-listings/upload-1000384866-1788249755431-8ki5my.webp",
  "public/business-listings/upload-1000384870-1788252743692-5fzhfi.webp",
  "public/business-listings/upload-1000376053-1787399246720-vicy0t.webp",
  "public/business-listings/upload-db7dbc34-3004-43a3-b116-7bddf9736762-1788249692603-b5fss2.webp",
];

const LOGO = "public/business-apply/upload-1000370796-1787398579033-hf1wp5.webp";

type ListingSeed = {
  title: string;
  description: string;
  price: string | null;
  minOrderQty: string | null;
  minOrderUnit: "KG" | "LITER" | "UNIT";
  capacityAmount: string | null;
  capacityUnit: "KG" | "LITER" | "UNIT";
  unit: "KG" | "LITER" | "UNIT";
  activity: string;
  brand: string | null;
  packSize: string | null;
  availability: "READY" | "INQUIRY" | "LIMITED";
  buyUrl: string | null;
  image: string;
};

const listings: ListingSeed[] = [
  {
    title: "کود کامل ۲۰-۲۰-۲۰ گلخانه",
    description: "کود محلول‌پاشی برای گلخانه و مزارع سبزی.",
    price: "980000",
    minOrderQty: "10",
    minOrderUnit: "KG",
    capacityAmount: "500",
    capacityUnit: "KG",
    unit: "KG",
    activity: "FERTILIZER",
    brand: "پارس‌کود",
    packSize: "کیسه ۲۵ کیلو",
    availability: "READY",
    buyUrl: "https://example.com/shop/npk-20-20-20",
    image: IMAGES[0]!,
  },
  {
    title: "سم کنه‌کش باغات",
    description: "برای درختان میوه؛ نیاز به هماهنگی قبل از ارسال.",
    price: null,
    minOrderQty: "5",
    minOrderUnit: "LITER",
    capacityAmount: "120",
    capacityUnit: "LITER",
    unit: "LITER",
    activity: "CROP_PROTECTION",
    brand: "آریا سم",
    packSize: "گالن ۵ لیتری",
    availability: "INQUIRY",
    buyUrl: "https://example.com/shop/acaricide",
    image: IMAGES[1]!,
  },
  {
    title: "بذر گوجه گلخانه‌ای هیبرید",
    description: "موجودی محدود فصل جاری.",
    price: "1450000",
    minOrderQty: "1",
    minOrderUnit: "UNIT",
    capacityAmount: "40",
    capacityUnit: "UNIT",
    unit: "UNIT",
    activity: "SEED",
    brand: "البرز سید",
    packSize: "قوطی ۱۰۰۰ عددی",
    availability: "LIMITED",
    buyUrl: "https://example.com/shop/tomato-seed",
    image: IMAGES[2]!,
  },
  {
    title: "هیومیک اسید مایع",
    description: "تقویت خاک و ریشه.",
    price: "420000",
    minOrderQty: "4",
    minOrderUnit: "LITER",
    capacityAmount: "200",
    capacityUnit: "LITER",
    unit: "LITER",
    activity: "FERTILIZER",
    brand: "خاک‌یار",
    packSize: "بطری ۱ لیتری",
    availability: "READY",
    buyUrl: "https://example.com/shop/humic",
    image: IMAGES[3]!,
  },
  {
    title: "کود اوره گرانوله",
    description: "بدون قیمت ثابت — فقط خرید آنلاین از فروشگاه.",
    price: null,
    minOrderQty: "50",
    minOrderUnit: "KG",
    capacityAmount: "2000",
    capacityUnit: "KG",
    unit: "KG",
    activity: "FERTILIZER",
    brand: "پتروشیمی",
    packSize: "کیسه ۵۰ کیلو",
    availability: "READY",
    buyUrl: "https://example.com/shop/urea",
    image: IMAGES[4]!,
  },
  {
    title: "پوشش مالچ کشاورزی",
    description: "رول آماده ارسال.",
    price: "275000",
    minOrderQty: "2",
    minOrderUnit: "UNIT",
    capacityAmount: "80",
    capacityUnit: "UNIT",
    unit: "UNIT",
    activity: "SPECIALTY",
    brand: "پلاست‌فارم",
    packSize: "رول ۱۰۰ متری",
    availability: "READY",
    buyUrl: null,
    image: IMAGES[5]!,
  },
];

async function cityId(conn: mysql.Connection, name: string) {
  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    "SELECT id, province_id AS provinceId FROM cities WHERE name = ? LIMIT 1",
    [name],
  );
  const row = rows[0];
  if (!row) throw new Error(`city not found: ${name}`);
  return { id: Number(row.id), provinceId: row.provinceId == null ? null : Number(row.provinceId) };
}

async function main() {
  const conn = await mysql.createConnection(resolveDatabaseUrl());
  try {
    const [existing] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT id FROM business_profiles WHERE slug = ? LIMIT 1",
      [SLUG],
    );
    if (existing[0]) {
      const businessId = Number(existing[0].id);
      const [oldListings] = await conn.query<mysql.RowDataPacket[]>(
        "SELECT id FROM inputs_supplier_listings WHERE business_id = ?",
        [businessId],
      );
      const oldIds = oldListings.map((row) => Number(row.id));
      if (oldIds.length > 0) {
        const marks = oldIds.map(() => "?").join(",");
        await conn.query(
          `DELETE FROM listing_buy_links WHERE kind = 'INPUTS' AND listing_id IN (${marks})`,
          oldIds,
        );
        await conn.query(
          `DELETE FROM inputs_supplier_listing_media WHERE listing_id IN (${marks})`,
          oldIds,
        );
        await conn.query(`DELETE FROM inputs_supplier_listings WHERE id IN (${marks})`, oldIds);
      }
      await conn.query("DELETE FROM inputs_business_profiles WHERE business_id = ?", [businessId]);
      await conn.query("DELETE FROM business_profiles WHERE id = ?", [businessId]);
    }

    const city = await cityId(conn, "کرج");
    const [parent] = await conn.query<mysql.ResultSetHeader>(
      `INSERT INTO business_profiles
        (slug, city_id, province_id, status, trust_level, listing_mode, published_at, created_at, updated_at)
       VALUES (?, ?, ?, 'ACTIVE', 2, 'BUY_LINK', NOW(3), NOW(3), NOW(3))`,
      [SLUG, city.id, city.provinceId],
    );
    const businessId = parent.insertId;

    await conn.query(
      `INSERT INTO inputs_business_profiles
        (business_id, status, roles, activity_categories, transaction_types, cooperation_types, payment_terms,
         coverage_province_ids, interest_tags, gallery_paths, name, description, logo_path, city_id, province_id,
         created_at, updated_at)
       VALUES (?, 'ACTIVE', CAST(? AS JSON), CAST(? AS JSON), CAST('[]' AS JSON), CAST('[]' AS JSON), CAST('[]' AS JSON),
         CAST('[]' AS JSON), CAST('[]' AS JSON), CAST('[]' AS JSON), ?, ?, ?, ?, ?, NOW(3), NOW(3))`,
      [
        businessId,
        JSON.stringify(["TRADER", "WHOLESALE"]),
        JSON.stringify(["FERTILIZER", "SEED", "CROP_PROTECTION"]),
        "فروشگاه آنلاین نهاده البرز",
        MARKER,
        LOGO,
        city.id,
        city.provinceId,
      ],
    );

    const created: Array<{ id: number; title: string; availability: string; hasBuyLink: boolean }> =
      [];

    for (const item of listings) {
      const [result] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO inputs_supplier_listings
          (business_id, title, description, unit, base_price, price_unit,
           min_order_qty, min_order_unit, capacity_amount, capacity_unit,
           activity_category, brand, pack_size, specs,
           status, approval_status, availability_status, published_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CAST(? AS JSON),
           'ACTIVE', 'APPROVED', ?, NOW(3), NOW(3), NOW(3))`,
        [
          businessId,
          item.title,
          item.description,
          item.unit,
          item.price,
          item.unit,
          item.minOrderQty,
          item.minOrderUnit,
          item.capacityAmount,
          item.capacityUnit,
          item.activity,
          item.brand,
          item.packSize,
          JSON.stringify({ note: MARKER }),
          item.availability,
        ],
      );
      const listingId = result.insertId;

      await conn.query(
        `INSERT INTO inputs_supplier_listing_media
          (listing_id, file_path, media_kind, sort_order, created_at, updated_at)
         VALUES (?, ?, 'IMAGE', 0, NOW(3), NOW(3))`,
        [listingId, item.image],
      );

      if (item.buyUrl) {
        await conn.query(
          `INSERT INTO listing_buy_links (kind, listing_id, url, created_at, updated_at)
           VALUES ('INPUTS', ?, ?, NOW(3), NOW(3))`,
          [listingId, item.buyUrl],
        );
      }

      created.push({
        id: listingId,
        title: item.title,
        availability: item.availability,
        hasBuyLink: Boolean(item.buyUrl),
      });
    }

    console.log(
      JSON.stringify(
        {
          url: `/inputs-suppliers/${SLUG}`,
          businessId,
          listings: created,
        },
        null,
        2,
      ),
    );
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
