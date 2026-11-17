/**
 * Four verified laboratory providers for the public list.
 * Safe to run again: it replaces rows whose slug starts with seed-lab-.
 */
import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

const SLUG_PREFIX = "seed-lab-";

type LabSeed = {
  phone: string;
  firstName: string;
  slug: string;
  name: string;
  cityName: string;
  latitude: string;
  longitude: string;
  address: string;
  description: string;
  specialty: Record<string, unknown>;
  priceAmount: string;
  offeringTitle: string;
};

const labs: LabSeed[] = [
  {
    phone: "09190000911",
    firstName: "آزمایشگاه البرز",
    slug: `${SLUG_PREFIX}karaj-soil`,
    name: "آزمایشگاه خاک و آب البرز سبز",
    cityName: "کرج",
    latitude: "35.8400000",
    longitude: "50.9391000",
    address: "کرج، میدان استاندارد، بلوار پژوهش",
    description: "آزمایش بافت خاک، شوری و آب آبیاری، با نمونه‌برداری در مزرعه.",
    specialty: {
      schemaId: "lab_v1",
      testMenu: ["SOIL", "WATER"],
      turnaroundDays: 3,
      samplePickup: true,
      sampleDropoff: true,
      accreditationNotes: "تأییدیه رسمی جهاد کشاورزی",
      hoursNotes: "شنبه تا چهارشنبه ۸ تا ۱۶",
    },
    priceAmount: "380000",
    offeringTitle: "تست کامل بافت خاک",
  },
  {
    phone: "09190000912",
    firstName: "آزمایشگاه طبرستان",
    slug: `${SLUG_PREFIX}sari-water`,
    name: "آزمایشگاه تخصصی کیمیا کشت طبرستان",
    cityName: "ساری",
    latitude: "36.5633000",
    longitude: "53.0601000",
    address: "ساری، خیابان کشاورز",
    description: "آنالیز شوری آب و خاک برای باغ‌های مرکبات و شالیزار.",
    specialty: {
      schemaId: "lab_v1",
      testMenu: ["WATER", "SOIL", "LEAF"],
      turnaroundDays: 4,
      sampleDropoff: true,
      accreditationNotes: "استاندارد ملی",
    },
    priceAmount: "420000",
    offeringTitle: "آنالیز شوری آب و خاک",
  },
  {
    phone: "09190000913",
    firstName: "آزمایشگاه زاگرس",
    slug: `${SLUG_PREFIX}isfahan-soil`,
    name: "مرکز پایش سلامت خاک زاگرس",
    cityName: "اصفهان",
    latitude: "32.6546000",
    longitude: "51.6680000",
    address: "اصفهان، شاهین‌شهر، بلوار دانشگاه",
    description: "سنجش ریزمغذی‌ها و باقی‌مانده سم، با پذیرش حضوری و پستی.",
    specialty: {
      schemaId: "lab_v1",
      testMenu: ["SOIL", "LEAF", "PESTICIDE_RESIDUE"],
      turnaroundDays: 2,
      sampleDropoff: true,
      accreditationNotes: "سنجش فلزات سنگین",
    },
    priceAmount: "510000",
    offeringTitle: "بسته سلامت خاک",
  },
  {
    phone: "09190000914",
    firstName: "آزمایشگاه شیراز",
    slug: `${SLUG_PREFIX}shiraz-organic`,
    name: "آزمایشگاه کشاورزی نوین‌آزما",
    cityName: "شیراز",
    latitude: "29.7210000",
    longitude: "52.5500000",
    address: "شیراز، کیلومتر ۵ جاده مرودشت، شهرک زراعی",
    description: "سنجش کربن آلی و آنالیز برگ برای پسته، گندم و کلزا.",
    specialty: {
      schemaId: "lab_v1",
      testMenu: ["SOIL", "LEAF", "FERTILIZER"],
      turnaroundDays: 4,
      sampleDropoff: true,
      hoursNotes: "ساعت کاری: ۸ الی ۱۷",
      accreditationNotes: "تحلیل ماده آلی",
    },
    priceAmount: "350000",
    offeringTitle: "سنجش کربن آلی خاک",
  },
];

async function cityByName(conn: mysql.Connection, name: string) {
  const [rows] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT id, province_id AS provinceId, name
     FROM cities
     WHERE deleted_at IS NULL AND name = ?
     ORDER BY id ASC
     LIMIT 1`,
    [name],
  );
  if (!rows[0]) throw new Error(`شهر «${name}» در جدول شهرها پیدا نشد`);
  return { id: Number(rows[0].id), provinceId: Number(rows[0].provinceId), name: String(rows[0].name) };
}

async function ownerId(conn: mysql.Connection, phone: string, firstName: string) {
  const [existing] = await conn.query<mysql.RowDataPacket[]>(
    "SELECT id FROM users WHERE phone = ? LIMIT 1",
    [phone],
  );
  if (existing[0]) return Number(existing[0].id);
  const [created] = await conn.query<mysql.ResultSetHeader>(
    `INSERT INTO users (first_name, last_name, phone, role, status, is_verified, created_at, updated_at)
     VALUES (?, 'نمونه', ?, 'CUSTOMER', 'ACTIVE', 1, NOW(3), NOW(3))`,
    [firstName, phone],
  );
  return Number(created.insertId);
}

async function main() {
  const conn = await mysql.createConnection(resolveDatabaseUrl());
  try {
    const [oldProfiles] = await conn.query<mysql.RowDataPacket[]>(
      "SELECT id FROM service_profiles WHERE slug LIKE ?",
      [`${SLUG_PREFIX}%`],
    );
    const oldIds = oldProfiles.map((row) => Number(row.id));
    if (oldIds.length > 0) {
      const marks = oldIds.map(() => "?").join(",");
      await conn.query(`DELETE FROM service_offerings WHERE service_profile_id IN (${marks})`, oldIds);
      await conn.query(`DELETE FROM service_profiles WHERE id IN (${marks})`, oldIds);
    }

    for (const lab of labs) {
      const city = await cityByName(conn, lab.cityName);
      const userId = await ownerId(conn, lab.phone, lab.firstName);
      const [profile] = await conn.query<mysql.ResultSetHeader>(
        `INSERT INTO service_profiles (
           owner_user_id, slug, name, description, contact_phone, status, trust_level,
           categories, coverage_province_ids, coverage_nationwide, interest_tags, gallery_paths,
           province_id, city_id, latitude, longitude, address, specialty_payload,
           published_at, created_at, updated_at
         ) VALUES (
           ?, ?, ?, ?, ?, 'ACTIVE', 2,
           ?, ?, 0, '[]', '[]',
           ?, ?, ?, ?, ?, ?, NOW(3), NOW(3), NOW(3)
         )`,
        [
          userId,
          lab.slug,
          lab.name,
          lab.description,
          lab.phone,
          JSON.stringify(["LAB"]),
          JSON.stringify([city.provinceId]),
          city.provinceId,
          city.id,
          lab.latitude,
          lab.longitude,
          lab.address,
          JSON.stringify(lab.specialty),
        ],
      );
      const profileId = Number(profile.insertId);
      await conn.query(
        `INSERT INTO service_offerings (
           service_profile_id, category, title, description, status, is_available,
           includes_operator, pricing_basis, price_rate, price_negotiable, currency,
           specialty_json, sort_order, published_at, created_at, updated_at
         ) VALUES (
           ?, 'LAB', ?, ?, 'ACTIVE', 1,
           0, 'PER_JOB', ?, 0, 'IRR',
           '{}', 0, NOW(3), NOW(3), NOW(3)
         )`,
        [profileId, lab.offeringTitle, lab.description, lab.priceAmount],
      );
      console.log(`seeded ${lab.name} (#${profileId})`);
    }
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
