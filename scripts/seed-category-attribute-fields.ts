import { and, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { categories } from "@/config/schema/tables";
import type { CategoryAttributeField } from "@modules/category/category-attribute-fields.utils";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { categories }, mode: "default" });

const MACHINERY_FIELDS: CategoryAttributeField[] = [
  { key: "brand", label: "برند", type: "text", placeholder: "مثلاً: John Deere", sortOrder: 0 },
  { key: "model", label: "مدل", type: "text", placeholder: "مثلاً: 6155M", sortOrder: 1 },
  { key: "created_year", label: "سال ساخت", type: "number", placeholder: "مثلاً: 1399", sortOrder: 2 },
  {
    key: "usage",
    label: "وضعیت کارکرد",
    type: "select",
    options: ["کاملا نو", "در حد نو", "کار کرده"],
    sortOrder: 3,
  },
  {
    key: "document_status",
    label: "وضعیت مدارک",
    type: "select",
    options: ["کامل", "در حال انتقال", "بدون مدرک"],
    sortOrder: 4,
  },
  {
    key: "lastic_status",
    label: "وضعیت لاستیک",
    type: "select",
    options: ["عالی", "خوب", "بیشتر از ۵۰٪", "نیاز به تعویض"],
    sortOrder: 5,
  },
  {
    key: "worked_hour",
    label: "ساعت کارکرد",
    type: "number",
    placeholder: "مثلاً: 3200",
    unit: "ساعت",
    sortOrder: 6,
  },
];

const LAND_FIELDS: CategoryAttributeField[] = [
  {
    key: "area",
    label: "مساحت",
    type: "number",
    placeholder: "مساحت به متر مربع",
    unit: "متر",
    sortOrder: 0,
  },
  { key: "waterSource", label: "منبع آب", type: "text", placeholder: "مثلاً: چاه / رودخانه", sortOrder: 1 },
  { key: "soilType", label: "نوع خاک", type: "text", placeholder: "مثلاً: لومی", sortOrder: 2 },
];

const PRODUCT_AREA_FIELDS: CategoryAttributeField[] = [
  {
    key: "area",
    label: "مساحت مزرعه/باغ مربوط به محصول",
    type: "number",
    placeholder: "مساحت به متر مربع",
    unit: "متر",
    sortOrder: 0,
  },
];

/** Slug fragments (after seed-cls- or any slug) → machinery */
const MACHINERY_SLUGS = [
  "machinery",
  "tractor",
  "sprayer",
  "irrigation-equipment",
  "harvester",
  "greenhouse-equipment",
  "parts",
  "mechanization",
];

const LAND_SLUGS = [
  "land-rent",
  "farm-land",
  "orchard-land",
  "greenhouse-rent",
  "warehouse-rent",
  "cold",
  "estate",
];

/** Crop/product roots that get farm area on OWNER_PRODUCT (and CLASSIFIED children). */
const AGRI_SLUGS = [
  "fruits",
  "vegetables",
  "grains-legumes",
  "livestock",
  "apple",
  "orange",
  "grape",
  "pomegranate",
  "date",
  "stone-fruit",
  "melon",
  "other-fruits",
  "tomato",
  "cucumber",
  "onion-garlic",
  "potato",
  "leafy",
  "pepper-eggplant",
  "other-vegetables",
  "wheat-barley",
  "rice",
  "corn",
  "legumes",
  "oilseeds",
  "cattle",
  "poultry",
  "dairy",
  "honey",
  "aquaculture",
];

function slugMatches(slug: string, fragments: string[]) {
  const normalized = slug.replace(/^seed-cls-/, "").toLowerCase();
  return fragments.some((fragment) => normalized === fragment || normalized.includes(fragment));
}

function resolveFieldsForCategory(input: {
  slug: string;
  name: string;
  domain: string;
}): CategoryAttributeField[] | null {
  const source = `${input.slug} ${input.name}`.toLowerCase();

  if (slugMatches(input.slug, MACHINERY_SLUGS) || /تراکتور|ماشین‌آلات|مکانیزاسیون|کمباین/.test(source)) {
    return MACHINERY_FIELDS;
  }

  // Inputs are not crop/land schemas
  if (
    slugMatches(input.slug, ["inputs", "seeds", "fertilizer", "pesticide", "feed", "packaging"]) ||
    /نهاده|بذر|کود|سم و|بسته‌بندی/.test(source)
  ) {
    return null;
  }

  // Agri before land: names like «میوه و باغات» must not match bare «باغ».
  if (
    slugMatches(input.slug, AGRI_SLUGS) ||
    /میوه|صیفی|غلات|دام و|زراعت|هندوانه|خربزه|گوجه|خیار|برنج|گندم|حبوبات/.test(source)
  ) {
    return PRODUCT_AREA_FIELDS;
  }

  if (
    slugMatches(input.slug, LAND_SLUGS) ||
    /زمین کشاورزی|اجاره زمین|سردخانه|املاک|انبار/.test(source)
  ) {
    return LAND_FIELDS;
  }

  return null;
}

async function main() {
  const rows = await db
    .select({
      id: categories.id,
      parentId: categories.parentId,
      slug: categories.slug,
      name: categories.name,
      domain: categories.domain,
    })
    .from(categories)
    .where(and(isNull(categories.deletedAt), inArray(categories.domain, ["CLASSIFIED", "OWNER_PRODUCT"])));

  const byId = new Map(rows.map((row) => [row.id, row]));
  let updated = 0;
  let skipped = 0;

  for (const row of rows) {
    const fields = resolveFieldsForCategory(row);
    if (!fields) {
      // Clear leftover schemas on categories that should inherit or have none
      const hasLeftoverInput =
        slugMatches(row.slug, ["inputs", "seeds", "fertilizer", "pesticide", "feed", "packaging"]) ||
        /نهاده|بذر|کود|سم و|بسته‌بندی|خوراک/.test(`${row.slug} ${row.name}`);

      if (hasLeftoverInput) {
        await db
          .update(categories)
          .set({ attributeFields: null, updatedAt: new Date() })
          .where(eq(categories.id, row.id));
      }

      skipped += 1;
      continue;
    }

    // Prefer parent schemas: children inherit via loader / client tree walk.
    let ancestorId = row.parentId;
    let coveredByAncestor = false;
    while (ancestorId != null) {
      const ancestor = byId.get(ancestorId);
      if (!ancestor) break;
      if (resolveFieldsForCategory(ancestor)) {
        coveredByAncestor = true;
        break;
      }
      ancestorId = ancestor.parentId;
    }
    if (coveredByAncestor) {
      skipped += 1;
      continue;
    }

    await db
      .update(categories)
      .set({
        attributeFields: fields,
        updatedAt: new Date(),
      })
      .where(eq(categories.id, row.id));

    updated += 1;
    console.log(`Updated #${row.id} [${row.domain}] ${row.slug} ← ${fields.length} fields`);
  }

  console.log(`Done. Updated ${updated} categories, skipped ${skipped} (no match or inherited).`);
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
