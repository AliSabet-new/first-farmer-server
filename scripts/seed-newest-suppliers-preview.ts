/**
 * Preview rows for the home «جدیدترین تأمین‌کنندگان» cards.
 * Safe to run again: it removes its own rows first (slug prefix seed-newest-).
 */
import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

const SLUG_PREFIX = "seed-newest-";
const MARKER = "seed-newest-suppliers";

const IMAGES = [
  "public/business-listings/upload-images-(1)-1791795826448-wts00i.webp",
  "public/business-listings/upload-1000386439-1788591543020-vcqo8c.webp",
  "public/business-listings/upload-1000386440-1788591543174-yoxcx7.webp",
  "public/business-listings/upload-1000386441-1788591543125-fatjqc.webp",
  "public/business-listings/upload-1000386443-1788592279345-c43zs5.webp",
  "public/business-listings/upload-images-1787999993310-qpmnk2.webp",
  "public/business-listings/upload-images-1787999999312-47qszv.webp",
  "public/business-listings/upload-images-1788000005848-si4rs3.webp",
  "public/business-listings/upload-1000384866-1788249755431-8ki5my.webp",
  "public/business-listings/upload-1000384870-1788252743692-5fzhfi.webp",
  "public/business-listings/upload-1000376053-1787399246720-vicy0t.webp",
  "public/business-listings/upload-db7dbc34-3004-43a3-b116-7bddf9736762-1788249692603-b5fss2.webp",
];

const LOGOS = [
  "public/avatars/upload-1000359318-1783766051047-tcsmw7.webp",
  "public/avatars/upload-inshot_20250927_161657878-(1)-1783235767143-to9xrq.webp",
  "public/avatars/upload-save_20251210_154936-1784004020605-tfvaep.webp",
  "public/business-apply/upload-1000370796-1787398579033-hf1wp5.webp",
  "public/business-apply/upload-1000370817-1787398579088-xfrejv.webp",
];

type ListingSeed = {
  title: string;
  price: string | null;
  qty: string | null;
  unit: "KG" | "TON" | "LITER" | "UNIT";
  image: string;
  activity?: string;
};

type StallSeed = {
  slug: string;
  kind: "PRODUCT" | "INPUTS" | "EQUIPMENT";
  name: string;
  city: string;
  /** Minutes before now. Smaller means newer on the strip. */
  ageMinutes: number;
  logo: string;
  listings: ListingSeed[];
};

const stalls: StallSeed[] = [
  {
    slug: `${SLUG_PREFIX}dates`,
    kind: "PRODUCT",
    name: "باغ خرمای بم",
    city: "بم",
    ageMinutes: 5,
    logo: LOGOS[0]!,
    listings: [
      { title: "خرمای مضافتی", price: "185000", qty: "12", unit: "KG", image: IMAGES[1]! },
      { title: "رطب درجه یک", price: "240000", qty: "8", unit: "KG", image: IMAGES[2]! },
      { title: "خرمای کبکاب", price: "160000", qty: "20", unit: "KG", image: IMAGES[3]! },
    ],
  },
  {
    slug: `${SLUG_PREFIX}citrus`,
    kind: "PRODUCT",
    name: "مرکبات شمال",
    city: "ساری",
    ageMinutes: 40,
    logo: LOGOS[1]!,
    listings: [
      { title: "پرتقال تامسون", price: "42000", qty: "5", unit: "TON", image: IMAGES[4]! },
      { title: "نارنگی یافا", price: null, qty: "3", unit: "TON", image: IMAGES[5]! },
    ],
  },
  {
    slug: `${SLUG_PREFIX}fertilizer`,
    kind: "INPUTS",
    name: "کود و سم پارس",
    city: "اصفهان",
    ageMinutes: 10,
    logo: LOGOS[2]!,
    listings: [
      { title: "کود کامل ۲۰-۲۰-۲۰", price: "980000", qty: "50", unit: "KG", image: IMAGES[6]!, activity: "FERTILIZER" },
      { title: "سم کنه کش", price: "310000", qty: "20", unit: "LITER", image: IMAGES[7]!, activity: "CROP_PROTECTION" },
    ],
  },
  {
    slug: `${SLUG_PREFIX}seed`,
    kind: "INPUTS",
    name: "بذر گلخانه البرز",
    city: "کرج",
    ageMinutes: 50,
    logo: LOGOS[3]!,
    listings: [
      { title: "بذر گوجه گلخانه‌ای", price: "1250000", qty: "1", unit: "UNIT", image: IMAGES[8]!, activity: "SEED" },
    ],
  },
  {
    slug: `${SLUG_PREFIX}irrigation`,
    kind: "EQUIPMENT",
    name: "آبیاری قطره‌ای جنوب",
    city: "شیراز",
    ageMinutes: 15,
    logo: LOGOS[4]!,
    listings: [
      { title: "نوار تیپ", price: "75000", qty: "100", unit: "UNIT", image: IMAGES[9]!, activity: "DRIP_SPRINKLER" },
      { title: "پمپ آبیاری", price: null, qty: "4", unit: "UNIT", image: IMAGES[10]!, activity: "IRRIGATION_PUMPS" },
    ],
  },
];

const extraEquipmentListings: ListingSeed[] = [
  { title: "فیلتر روغن تراکتور", price: "420000", qty: "30", unit: "UNIT", image: IMAGES[11]!, activity: "SPARE_PARTS" },
  { title: "تیغه گاوآهن", price: "890000", qty: "6", unit: "UNIT", image: IMAGES[0]!, activity: "TRACTOR_IMPLEMENTS" },
];

async function cityId(conn: mysql.Connection, name: string) {
  const [rows] = await conn.query<mysql.RowDataPacket[]>("SELECT id, province_id AS provinceId FROM cities WHERE name = ? LIMIT 1", [
    name,
  ]);
  const row = rows[0];
  if (!row) throw new Error(`city not found: ${name}`);
  return { id: Number(row.id), provinceId: row.provinceId == null ? null : Number(row.provinceId) };
}

async function insertListing(
  conn: mysql.Connection,
  kind: StallSeed["kind"],
  businessId: number,
  item: ListingSeed,
  ageMinutes: number,
) {
  const table =
    kind === "PRODUCT"
      ? "product_supplier_listings"
      : kind === "INPUTS"
        ? "inputs_supplier_listings"
        : "equipment_supplier_listings";
  const media =
    kind === "PRODUCT"
      ? "product_supplier_listing_media"
      : kind === "INPUTS"
        ? "inputs_supplier_listing_media"
        : "equipment_supplier_listing_media";

  const activitySql = kind === "PRODUCT" ? "" : ", activity_category, specs";
  const activityVal = kind === "PRODUCT" ? "" : ", ?, CAST(? AS JSON)";
  const params: Array<string | number | null> = [
    businessId,
    item.title,
    MARKER,
    item.unit,
    item.price,
    item.qty,
    item.unit,
    ageMinutes,
    ageMinutes,
    ageMinutes,
  ];
  if (kind !== "PRODUCT") {
    params.push(item.activity ?? (kind === "INPUTS" ? "FERTILIZER" : "SPECIALTY"), "{}");
  }

  const [result] = await conn.query<mysql.ResultSetHeader>(
    `INSERT INTO ${table}
      (business_id, title, description, unit, base_price, capacity_amount, capacity_unit,
       status, approval_status, availability_status, published_at, created_at, updated_at${activitySql})
     VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 'APPROVED', 'READY',
       DATE_SUB(NOW(3), INTERVAL ? MINUTE), DATE_SUB(NOW(3), INTERVAL ? MINUTE), DATE_SUB(NOW(3), INTERVAL ? MINUTE)${activityVal})`,
    params,
  );

  await conn.query(
    `INSERT INTO ${media} (listing_id, file_path, media_kind, sort_order, created_at, updated_at)
     VALUES (?, ?, 'IMAGE', 0, DATE_SUB(NOW(3), INTERVAL ? MINUTE), DATE_SUB(NOW(3), INTERVAL ? MINUTE))`,
    [result.insertId, item.image, ageMinutes, ageMinutes],
  );
}

async function main() {
  const conn = await mysql.createConnection(resolveDatabaseUrl());
  try {
    const [seedParents] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT id FROM business_profiles WHERE slug LIKE ?",
      [`${SLUG_PREFIX}%`],
    );
    const seedIds = seedParents.map((row) => Number(row.id));
    if (seedIds.length > 0) {
      const marks = seedIds.map(() => "?").join(",");
      for (const table of [
        "product_business_profiles",
        "inputs_business_profiles",
        "equipment_business_profiles",
      ]) {
        await conn.query(`DELETE FROM ${table} WHERE business_id IN (${marks})`, seedIds);
      }
      await conn.query(`DELETE FROM business_profiles WHERE id IN (${marks})`, seedIds);
    }

    const [existing] = await conn.query<mysql.RowDataPacket[]>(
      `SELECT bp.id
       FROM business_profiles bp
       INNER JOIN equipment_business_profiles child ON child.business_id = bp.id
       WHERE bp.deleted_at IS NULL AND bp.status = 'ACTIVE' AND child.status = 'ACTIVE'
       ORDER BY child.created_at DESC
       LIMIT 1`,
    );
    const equipmentId = existing[0] ? Number(existing[0].id) : null;

    if (equipmentId) {
      const [old] = await conn.query<mysql.RowDataPacket[]>(
        "SELECT id FROM equipment_supplier_listings WHERE business_id = ? AND description = ?",
        [equipmentId, MARKER],
      );
      const oldIds = old.map((row) => Number(row.id));
      if (oldIds.length > 0) {
        const marks = oldIds.map(() => "?").join(",");
        await conn.query(`DELETE FROM equipment_supplier_listing_media WHERE listing_id IN (${marks})`, oldIds);
        await conn.query(`DELETE FROM equipment_supplier_listings WHERE id IN (${marks})`, oldIds);
      }
      for (const [index, item] of extraEquipmentListings.entries()) {
        await insertListing(conn, "EQUIPMENT", equipmentId, item, 2 + index);
      }
    }

    for (const stall of stalls) {
      const city = await cityId(conn, stall.city);
      const [parent] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO business_profiles
          (slug, city_id, province_id, status, trust_level, listing_mode, published_at, created_at, updated_at)
         VALUES (?, ?, ?, 'ACTIVE', 2, 'INQUIRY',
           DATE_SUB(NOW(3), INTERVAL ? MINUTE), DATE_SUB(NOW(3), INTERVAL ? MINUTE), DATE_SUB(NOW(3), INTERVAL ? MINUTE))`,
        [stall.slug, city.id, city.provinceId, stall.ageMinutes, stall.ageMinutes, stall.ageMinutes],
      );
      const childTable =
        stall.kind === "PRODUCT"
          ? "product_business_profiles"
          : stall.kind === "INPUTS"
            ? "inputs_business_profiles"
            : "equipment_business_profiles";
      await conn.query(
        `INSERT INTO ${childTable}
          (business_id, status, roles, activity_categories, transaction_types, cooperation_types, payment_terms,
           coverage_province_ids, interest_tags, gallery_paths, name, description, logo_path, city_id, province_id,
           created_at, updated_at)
         VALUES (?, 'ACTIVE', CAST('[]' AS JSON), CAST('[]' AS JSON), CAST('[]' AS JSON), CAST('[]' AS JSON), CAST('[]' AS JSON),
           CAST('[]' AS JSON), CAST('[]' AS JSON), CAST('[]' AS JSON), ?, ?, ?, ?, ?,
           DATE_SUB(NOW(3), INTERVAL ? MINUTE), DATE_SUB(NOW(3), INTERVAL ? MINUTE))`,
        [parent.insertId, stall.name, MARKER, stall.logo, city.id, city.provinceId, stall.ageMinutes, stall.ageMinutes],
      );
      for (const [index, item] of stall.listings.entries()) {
        await insertListing(conn, stall.kind, parent.insertId, item, stall.ageMinutes + index);
      }
    }

    console.log(
      JSON.stringify({
        equipmentId,
        seeded: stalls.map((stall) => ({ slug: stall.slug, kind: stall.kind, listings: stall.listings.length })),
      }),
    );
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
