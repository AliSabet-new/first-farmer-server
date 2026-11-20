/**
 * Three verified greenhouse providers for the public list (P0 farmer language).
 * Safe to run again: deletes prior seed-gh-* profiles + their ledger rows first.
 */
import mysql from "mysql2/promise";

import { resolveDatabaseUrl } from "./database-url";

const SLUG_PREFIX = "seed-gh-";

type GreenhouseSeed = {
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
  inventory: Array<{
    crop: string;
    variety: string;
    plantKind: "SEEDLING" | "SAPLING" | "POTTED_PLANT";
    supplyMode: "STOCK" | "SEED_TO_SEEDLING";
    stage: "SEEDLING" | "READY_FOR_TRANSPLANT";
    unit: "TRAY" | "PLANT" | "POT";
    cellsPerTray: number | null;
    quantity: string;
    priceAmount: string;
    notes: string;
  }>;
  capacity: Array<{
    intent: "RESERVE_CAPACITY" | "RENT_SPACE";
    crop: string | null;
    unit: string;
    totalAmount: string;
    notes: string;
  }>;
};

const houses: GreenhouseSeed[] = [
  {
    phone: "09190000901",
    firstName: "نشای یزد",
    slug: `${SLUG_PREFIX}yazd-tomato`,
    name: "گلخانه نشای آماده یزد",
    cityName: "یزد",
    latitude: "31.8974000",
    longitude: "54.3569000",
    address: "یزد، جاده تفت، کیلومتر ۸",
    description:
      "نشای آماده تحویل گوجه‌فرنگی و فلفل، به‌همراه سفارش تولید نشا برای تاریخ آینده.",
    specialty: {
      schemaId: "greenhouse_v1",
      facilityTypes: ["PLASTIC", "MULTI_SPAN"],
      coveredAreaM2: 4200,
      growingSystems: ["SOIL", "HYDROPONIC"],
      climateControl: "PAD_FAN",
      primaryCrops: ["گوجه‌فرنگی", "فلفل دلمه‌ای"],
      offersNurseryStock: true,
      offersProductionCapacity: true,
      offersSpaceRental: false,
      pickupAvailable: true,
      deliveryAvailable: true,
    },
    inventory: [
      {
        crop: "گوجه‌فرنگی",
        variety: "۸۳۲۰",
        plantKind: "SEEDLING",
        supplyMode: "STOCK",
        stage: "READY_FOR_TRANSPLANT",
        unit: "TRAY",
        cellsPerTray: 128,
        quantity: "240",
        priceAmount: "185000",
        notes: "آماده تحویل — سینی ۱۲۸ حجره‌ای",
      },
      {
        crop: "فلفل دلمه‌ای",
        variety: "کالیفرنیا",
        plantKind: "SEEDLING",
        supplyMode: "STOCK",
        stage: "READY_FOR_TRANSPLANT",
        unit: "PLANT",
        cellsPerTray: null,
        quantity: "2000",
        priceAmount: "6500",
        notes: "آماده تحویل — دو هزار نشا",
      },
      {
        crop: "خیار",
        variety: "بذر کشاورز",
        plantKind: "SEEDLING",
        supplyMode: "SEED_TO_SEEDLING",
        stage: "SEEDLING",
        unit: "PLANT",
        cellsPerTray: null,
        quantity: "5000",
        priceAmount: "2800",
        notes: "قابل سفارش — بذر را می‌گیریم و نشا تحویل می‌دهیم",
      },
    ],
    capacity: [
      {
        intent: "RESERVE_CAPACITY",
        crop: "فلفل دلمه‌ای",
        unit: "TRAY",
        totalAmount: "180",
        notes: "سفارش تولید نشا — تحویل حدود ۳۰ روزه",
      },
    ],
  },
  {
    phone: "09190000902",
    firstName: "نشای کرج",
    slug: `${SLUG_PREFIX}karaj-cucumber`,
    name: "گلخانه نشای خیار کرج",
    cityName: "کرج",
    latitude: "35.8400000",
    longitude: "50.9391000",
    address: "کرج، محمدشهر، بلوار گلخانه",
    description: "نشای آماده خیار و امکان سفارش تولید نشا برای تاریخ موردنظر.",
    specialty: {
      schemaId: "greenhouse_v1",
      facilityTypes: ["GLASS"],
      coveredAreaM2: 2600,
      growingSystems: ["HYDROPONIC"],
      climateControl: "FULL",
      primaryCrops: ["خیار"],
      offersNurseryStock: true,
      offersProductionCapacity: true,
      offersSpaceRental: false,
      pickupAvailable: true,
      deliveryAvailable: false,
    },
    inventory: [
      {
        crop: "خیار",
        variety: "ناگین",
        plantKind: "SEEDLING",
        supplyMode: "STOCK",
        stage: "READY_FOR_TRANSPLANT",
        unit: "PLANT",
        cellsPerTray: null,
        quantity: "8000",
        priceAmount: "4500",
        notes: "آماده تحویل — تحویل حضوری از گلخانه",
      },
      {
        crop: "گوجه‌فرنگی",
        variety: "هیبرید",
        plantKind: "SEEDLING",
        supplyMode: "STOCK",
        stage: "READY_FOR_TRANSPLANT",
        unit: "TRAY",
        cellsPerTray: 128,
        quantity: "90",
        priceAmount: "210000",
        notes: "سینی ۱۲۸ حجره، آماده انتقال",
      },
      {
        crop: "فلفل",
        variety: "بذر مشتری",
        plantKind: "SEEDLING",
        supplyMode: "SEED_TO_SEEDLING",
        stage: "SEEDLING",
        unit: "PLANT",
        cellsPerTray: null,
        quantity: "4000",
        priceAmount: "3200",
        notes: "بذر را می‌گیریم و نشا تحویل می‌دهیم",
      },
    ],
    capacity: [
      {
        intent: "RESERVE_CAPACITY",
        crop: "خیار",
        unit: "PLANT",
        totalAmount: "15000",
        notes: "سفارش تولید نشا برای ماه آینده",
      },
    ],
  },
  {
    phone: "09190000903",
    firstName: "فضای شیراز",
    slug: `${SLUG_PREFIX}shiraz-space`,
    name: "اجاره فضای گلخانه شیراز",
    cityName: "شیراز",
    latitude: "29.5918000",
    longitude: "52.5837000",
    address: "شیراز، شهرک گلخانه‌ای صدرا",
    description: "اجاره فضای گلخانه پوشش‌دار برای کشت کوتاه‌مدت.",
    specialty: {
      schemaId: "greenhouse_v1",
      facilityTypes: ["PLASTIC", "TUNNEL"],
      coveredAreaM2: 6000,
      growingSystems: ["SOIL"],
      climateControl: "HEATING",
      primaryCrops: ["توت‌فرنگی", "گوجه‌فرنگی"],
      offersNurseryStock: true,
      offersProductionCapacity: false,
      offersSpaceRental: true,
      pickupAvailable: false,
      deliveryAvailable: false,
    },
    inventory: [
      {
        crop: "توت‌فرنگی",
        variety: "کاماروسا",
        plantKind: "POTTED_PLANT",
        supplyMode: "STOCK",
        stage: "READY_FOR_TRANSPLANT",
        unit: "POT",
        cellsPerTray: null,
        quantity: "1500",
        priceAmount: "28000",
        notes: "گلدان آماده کاشت",
      },
      {
        crop: "گوجه‌فرنگی",
        variety: "چری",
        plantKind: "SAPLING",
        supplyMode: "STOCK",
        stage: "SEEDLING",
        unit: "PLANT",
        cellsPerTray: null,
        quantity: "3000",
        priceAmount: "7000",
        notes: "نهال گلدانی برای انتقال",
      },
    ],
    capacity: [
      {
        intent: "RENT_SPACE",
        crop: null,
        unit: "M2",
        totalAmount: "1200",
        notes: "اجاره فضای گلخانه — آبیاری قطره‌ای آماده",
      },
    ],
  },
];

async function ensureSchema(conn: mysql.Connection) {
  const [cols] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT COLUMN_TYPE AS columnType
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'service_requests' AND COLUMN_NAME = 'category'`,
  );
  const columnType = String(cols[0]?.columnType ?? "");
  if (columnType && !columnType.includes("GREENHOUSE")) {
    const next = columnType.replace(/\)\s*$/, ",'GREENHOUSE')");
    for (const table of ["service_offerings", "service_presence", "service_requests"]) {
      await conn.query(`ALTER TABLE \`${table}\` MODIFY COLUMN \`category\` ${next} NOT NULL`);
    }
  }

  const [tables] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT TABLE_NAME AS name FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('greenhouse_inventory_items', 'greenhouse_capacity_pools')`,
  );
  const names = new Set(tables.map((row) => String(row.name)));
  if (!names.has("greenhouse_inventory_items")) {
    await conn.query(`
      CREATE TABLE greenhouse_inventory_items (
        id bigint unsigned NOT NULL AUTO_INCREMENT,
        service_profile_id bigint unsigned NOT NULL,
        crop varchar(120) NOT NULL,
        variety varchar(120) DEFAULT NULL,
        plant_kind enum('SEEDLING','SAPLING','POTTED_PLANT') NOT NULL,
        supply_mode enum('STOCK','SEED_TO_SEEDLING') NOT NULL DEFAULT 'STOCK',
        stage enum('SEEDLING','READY_FOR_TRANSPLANT') NOT NULL,
        unit enum('TRAY','PLANT','POT') NOT NULL,
        cells_per_tray int unsigned DEFAULT NULL,
        quantity decimal(15,2) NOT NULL,
        reserved_quantity decimal(15,2) NOT NULL DEFAULT '0.00',
        ready_from timestamp(3) NULL DEFAULT NULL,
        notes text,
        price_amount decimal(18,2) DEFAULT NULL,
        visibility enum('PUBLIC','HIDDEN') NOT NULL DEFAULT 'PUBLIC',
        listing_status enum('ACTIVE','DEPLETED','WITHDRAWN') NOT NULL DEFAULT 'ACTIVE',
        created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updated_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        deleted_at timestamp(3) NULL DEFAULT NULL,
        PRIMARY KEY (id),
        KEY ix_gh_inventory_profile_status (service_profile_id, listing_status, visibility),
        KEY ix_gh_inventory_crop_stage (crop, stage, listing_status),
        CONSTRAINT greenhouse_inventory_items_profile_fk FOREIGN KEY (service_profile_id) REFERENCES service_profiles (id) ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
  }
  const [supplyCols] = await conn.query<mysql.RowDataPacket[]>(
    `SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'greenhouse_inventory_items' AND COLUMN_NAME = 'supply_mode'`,
  );
  if (names.has("greenhouse_inventory_items") && supplyCols.length === 0) {
    await conn.query(
      `ALTER TABLE greenhouse_inventory_items
       ADD COLUMN supply_mode enum('STOCK','SEED_TO_SEEDLING') NOT NULL DEFAULT 'STOCK' AFTER plant_kind`,
    );
  }
  if (!names.has("greenhouse_capacity_pools")) {
    await conn.query(`
      CREATE TABLE greenhouse_capacity_pools (
        id bigint unsigned NOT NULL AUTO_INCREMENT,
        service_profile_id bigint unsigned NOT NULL,
        intent enum('RESERVE_CAPACITY','RENT_SPACE') NOT NULL,
        crop varchar(120) DEFAULT NULL,
        variety varchar(120) DEFAULT NULL,
        unit varchar(16) NOT NULL,
        total_amount decimal(15,2) NOT NULL,
        reserved_amount decimal(15,2) NOT NULL DEFAULT '0.00',
        window_from timestamp(3) NULL DEFAULT NULL,
        window_to timestamp(3) NULL DEFAULT NULL,
        notes text,
        visibility enum('PUBLIC','HIDDEN') NOT NULL DEFAULT 'PUBLIC',
        status enum('OPEN','CLOSED') NOT NULL DEFAULT 'OPEN',
        created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updated_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        deleted_at timestamp(3) NULL DEFAULT NULL,
        PRIMARY KEY (id),
        KEY ix_gh_capacity_profile_status (service_profile_id, status, visibility),
        KEY ix_gh_capacity_crop (crop, status),
        CONSTRAINT greenhouse_capacity_pools_profile_fk FOREIGN KEY (service_profile_id) REFERENCES service_profiles (id) ON DELETE CASCADE ON UPDATE CASCADE
      )
    `);
  }
}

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

async function deleteOldSeedData(conn: mysql.Connection) {
  const [oldProfiles] = await conn.query<mysql.RowDataPacket[]>(
    "SELECT id FROM service_profiles WHERE slug LIKE ?",
    [`${SLUG_PREFIX}%`],
  );
  const oldIds = oldProfiles.map((row) => Number(row.id));
  if (oldIds.length === 0) {
    console.log("no previous seed-gh profiles to delete");
    return;
  }
  const marks = oldIds.map(() => "?").join(",");
  await conn.query(`DELETE FROM greenhouse_inventory_items WHERE service_profile_id IN (${marks})`, oldIds);
  await conn.query(`DELETE FROM greenhouse_capacity_pools WHERE service_profile_id IN (${marks})`, oldIds);
  await conn.query(
    `DELETE FROM service_offerings WHERE service_profile_id IN (${marks})`,
    oldIds,
  ).catch(() => undefined);
  await conn.query(
    `DELETE FROM service_presence WHERE service_profile_id IN (${marks})`,
    oldIds,
  ).catch(() => undefined);
  await conn.query(`DELETE FROM service_profiles WHERE id IN (${marks})`, oldIds);
  console.log(`deleted ${oldIds.length} old seed greenhouse profile(s)`);
}

async function main() {
  const conn = await mysql.createConnection(resolveDatabaseUrl());
  try {
    await ensureSchema(conn);
    await deleteOldSeedData(conn);

    for (const house of houses) {
      const city = await cityByName(conn, house.cityName);
      const userId = await ownerId(conn, house.phone, house.firstName);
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
          house.slug,
          house.name,
          house.description,
          house.phone,
          JSON.stringify(["GREENHOUSE"]),
          JSON.stringify([city.provinceId]),
          city.provinceId,
          city.id,
          house.latitude,
          house.longitude,
          house.address,
          JSON.stringify(house.specialty),
        ],
      );
      const profileId = Number(profile.insertId);
      for (const item of house.inventory) {
        await conn.query(
          `INSERT INTO greenhouse_inventory_items (
             service_profile_id, crop, variety, plant_kind, supply_mode, stage, unit, cells_per_tray,
             quantity, price_amount, notes, visibility, listing_status, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PUBLIC', 'ACTIVE', NOW(3), NOW(3))`,
          [
            profileId,
            item.crop,
            item.variety,
            item.plantKind,
            item.supplyMode,
            item.stage,
            item.unit,
            item.cellsPerTray,
            item.quantity,
            item.priceAmount,
            item.notes,
          ],
        );
      }
      for (const pool of house.capacity) {
        await conn.query(
          `INSERT INTO greenhouse_capacity_pools (
             service_profile_id, intent, crop, unit, total_amount, notes,
             visibility, status, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, 'PUBLIC', 'OPEN', NOW(3), NOW(3))`,
          [profileId, pool.intent, pool.crop, pool.unit, pool.totalAmount, pool.notes],
        );
      }
      console.log(`seeded ${house.name} (#${profileId})`);
    }
  } finally {
    await conn.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
