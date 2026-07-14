import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { businessTypes, catalogProducts } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { businessTypes, catalogProducts }, mode: "default" });

const BUSINESS_TYPES = [
  {
    slug: "supplier",
    name: "تأمین‌کننده",
    description: "تأمین‌کننده محصولات کشاورزی",
    sortOrder: 1,
  },
] as const;

const CATALOG_PRODUCTS = [
  {
    slug: "wheat",
    name: "گندم",
    description: "گندم خوراکی و بذری",
    defaultUnit: "TON" as const,
    sortOrder: 1,
  },
  {
    slug: "barley",
    name: "جو",
    description: "جو دامی و خوراکی",
    defaultUnit: "TON" as const,
    sortOrder: 2,
  },
  {
    slug: "corn",
    name: "ذرت",
    description: "ذرت دانه‌ای و علوفه‌ای",
    defaultUnit: "TON" as const,
    sortOrder: 3,
  },
] as const;

async function upsertBusinessTypes() {
  for (const row of BUSINESS_TYPES) {
    const [existing] = await db
      .select({ id: businessTypes.id })
      .from(businessTypes)
      .where(eq(businessTypes.slug, row.slug))
      .limit(1);

    if (existing) {
      await db
        .update(businessTypes)
        .set({
          name: row.name,
          description: row.description,
          sortOrder: row.sortOrder,
          isActive: true,
        })
        .where(eq(businessTypes.id, existing.id));
      console.log(`updated business_type ${row.slug}`);
      continue;
    }

    await db.insert(businessTypes).values({
      slug: row.slug,
      name: row.name,
      description: row.description,
      sortOrder: row.sortOrder,
      isActive: true,
    });
    console.log(`inserted business_type ${row.slug}`);
  }
}

async function upsertCatalogProducts() {
  for (const row of CATALOG_PRODUCTS) {
    const [existing] = await db
      .select({ id: catalogProducts.id })
      .from(catalogProducts)
      .where(eq(catalogProducts.slug, row.slug))
      .limit(1);

    if (existing) {
      await db
        .update(catalogProducts)
        .set({
          name: row.name,
          description: row.description,
          defaultUnit: row.defaultUnit,
          sortOrder: row.sortOrder,
          isActive: true,
        })
        .where(eq(catalogProducts.id, existing.id));
      console.log(`updated catalog_product ${row.slug}`);
      continue;
    }

    await db.insert(catalogProducts).values({
      slug: row.slug,
      name: row.name,
      description: row.description,
      defaultUnit: row.defaultUnit,
      sortOrder: row.sortOrder,
      isActive: true,
    });
    console.log(`inserted catalog_product ${row.slug}`);
  }
}

async function main() {
  await upsertBusinessTypes();
  await upsertCatalogProducts();
  console.log("Business foundation seed complete.");
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
