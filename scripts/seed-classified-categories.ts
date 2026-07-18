import { and, eq, like } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { categories } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { categories }, mode: "default" });

const SEED_SLUG_PREFIX = "seed-cls-";

type SeedCategoryNode = {
  slug: string;
  name: string;
  sortOrder: number;
  children?: SeedCategoryNode[];
};

/** CLASSIFIED domain tree — products & ads category picker */
const classifiedCategoryTree: SeedCategoryNode[] = [
  {
    slug: "fruits",
    name: "میوه و باغات",
    sortOrder: 1,
    children: [
      { slug: "apple", name: "سیب", sortOrder: 1 },
      { slug: "orange", name: "پرتقال و مرکبات", sortOrder: 2 },
      { slug: "grape", name: "انگور", sortOrder: 3 },
      { slug: "pomegranate", name: "انار", sortOrder: 4 },
      { slug: "date", name: "خرما", sortOrder: 5 },
      { slug: "stone-fruit", name: "هلو، شلیل و آلو", sortOrder: 6 },
      { slug: "melon", name: "هندوانه و خربزه", sortOrder: 7 },
      { slug: "other-fruits", name: "سایر میوه‌ها", sortOrder: 8 },
    ],
  },
  {
    slug: "vegetables",
    name: "صیفی‌جات",
    sortOrder: 2,
    children: [
      { slug: "tomato", name: "گوجه فرنگی", sortOrder: 1 },
      { slug: "cucumber", name: "خیار", sortOrder: 2 },
      { slug: "onion-garlic", name: "پیاز و سیر", sortOrder: 3 },
      { slug: "potato", name: "سیب‌زمینی", sortOrder: 4 },
      { slug: "leafy", name: "سبزیجات برگی", sortOrder: 5 },
      { slug: "pepper-eggplant", name: "فلفل و بادمجان", sortOrder: 6 },
      { slug: "other-vegetables", name: "سایر صیفی‌جات", sortOrder: 7 },
    ],
  },
  {
    slug: "grains-legumes",
    name: "غلات و حبوبات",
    sortOrder: 3,
    children: [
      { slug: "wheat-barley", name: "گندم و جو", sortOrder: 1 },
      { slug: "rice", name: "برنج", sortOrder: 2 },
      { slug: "corn", name: "ذرت", sortOrder: 3 },
      { slug: "legumes", name: "حبوبات (لوبیا، نخود، ...)", sortOrder: 4 },
      { slug: "oilseeds", name: "دانه‌های روغنی", sortOrder: 5 },
    ],
  },
  {
    slug: "livestock",
    name: "دام و طیور",
    sortOrder: 4,
    children: [
      { slug: "cattle", name: "گاو و گوسفند", sortOrder: 1 },
      { slug: "poultry", name: "مرغ و طیور", sortOrder: 2 },
      { slug: "dairy", name: "شیر و فرآورده لبنی", sortOrder: 3 },
      { slug: "honey", name: "عسل و زنبورداری", sortOrder: 4 },
      { slug: "aquaculture", name: "آبزی‌پروری", sortOrder: 5 },
    ],
  },
  {
    slug: "inputs",
    name: "نهاده و کود",
    sortOrder: 5,
    children: [
      { slug: "seeds", name: "بذر و نهال", sortOrder: 1 },
      { slug: "fertilizer", name: "کود و خاک", sortOrder: 2 },
      { slug: "pesticide", name: "سم و آفت‌کش", sortOrder: 3 },
      { slug: "feed", name: "خوراک دام و طیور", sortOrder: 4 },
      { slug: "packaging", name: "بسته‌بندی", sortOrder: 5 },
    ],
  },
  {
    slug: "machinery",
    name: "ماشین‌آلات و تجهیزات",
    sortOrder: 6,
    children: [
      { slug: "tractor", name: "تراکتور و ادوات", sortOrder: 1 },
      { slug: "sprayer", name: "سمپاش و پاشنده", sortOrder: 2 },
      { slug: "irrigation-equipment", name: "تجهیزات آبیاری", sortOrder: 3 },
      { slug: "harvester", name: "برداشت و درو", sortOrder: 4 },
      { slug: "greenhouse-equipment", name: "تجهیزات گلخانه", sortOrder: 5 },
      { slug: "parts", name: "قطعات و لوازم یدکی", sortOrder: 6 },
    ],
  },
  {
    slug: "land-rent",
    name: "زمین و اجاره",
    sortOrder: 7,
    children: [
      { slug: "farm-land", name: "زمین کشاورزی", sortOrder: 1 },
      { slug: "orchard-land", name: "باغ و مزرعه", sortOrder: 2 },
      { slug: "greenhouse-rent", name: "اجاره گلخانه", sortOrder: 3 },
      { slug: "warehouse-rent", name: "انبار و سردخانه", sortOrder: 4 },
    ],
  },
  {
    slug: "services",
    name: "خدمات کشاورزی",
    sortOrder: 8,
    children: [
      { slug: "harvest-service", name: "برداشت و کارگر", sortOrder: 1 },
      { slug: "transport", name: "حمل و نقل", sortOrder: 2 },
      { slug: "consulting", name: "مشاوره و آموزش", sortOrder: 3 },
      { slug: "soil-lab", name: "آزمایش خاک و آب", sortOrder: 4 },
      { slug: "maintenance", name: "تعمیر و نگهداری", sortOrder: 5 },
    ],
  },
];

const toSeedSlug = (slug: string) => `${SEED_SLUG_PREFIX}${slug}`;

type SeedDomain = "CLASSIFIED" | "OWNER_PRODUCT";

async function findCategoryBySlug(domain: SeedDomain, slug: string) {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.domain, domain), eq(categories.slug, slug)))
    .limit(1);

  return row?.id ?? null;
}

async function upsertCategoryNode(
  domain: SeedDomain,
  node: SeedCategoryNode,
  parentId: number | null,
): Promise<number> {
  const slug = toSeedSlug(node.slug);

  const existingId = await findCategoryBySlug(domain, slug);
  if (existingId) {
    await db
      .update(categories)
      .set({
        name: node.name,
        parentId,
        sortOrder: node.sortOrder,
        status: "ACTIVE",
        updatedAt: new Date(),
      })
      .where(eq(categories.id, existingId));

    const categoryId = existingId;

    if (node.children?.length) {
      for (const child of node.children) {
        await upsertCategoryNode(domain, child, categoryId);
      }
    }

    return categoryId;
  }

  const [inserted] = await db
    .insert(categories)
    .values({
      domain,
      parentId,
      name: node.name,
      slug,
      sortOrder: node.sortOrder,
      status: "ACTIVE",
    })
    .$returningId();

  if (node.children?.length) {
    for (const child of node.children) {
      await upsertCategoryNode(domain, child, inserted.id);
    }
  }

  return inserted.id;
}

async function clearSeedCategories(domain: SeedDomain) {
  const rows = await db
    .select({ id: categories.id, parentId: categories.parentId })
    .from(categories)
    .where(and(eq(categories.domain, domain), like(categories.slug, `${SEED_SLUG_PREFIX}%`)));

  if (rows.length === 0) return 0;

  const ids = new Set(rows.map((row) => row.id));
  const leafIds = rows.filter((row) => !rows.some((other) => other.parentId === row.id)).map((row) => row.id);

  for (const id of leafIds) {
    await db.delete(categories).where(eq(categories.id, id));
    ids.delete(id);
  }

  while (ids.size > 0) {
    const remaining = [...ids];
    for (const id of remaining) {
      const [row] = await db
        .select({ parentId: categories.parentId })
        .from(categories)
        .where(eq(categories.id, id))
        .limit(1);

      if (!row) {
        ids.delete(id);
        continue;
      }

      const hasChildren = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.parentId, id))
        .limit(1);

      if (hasChildren.length > 0) continue;

      await db.delete(categories).where(eq(categories.id, id));
      ids.delete(id);
    }

    if (remaining.length === ids.size) {
      throw new Error("Could not clear seeded categories — child rows may still exist.");
    }
  }

  return rows.length;
}

function countNodes(nodes: SeedCategoryNode[]): number {
  return nodes.reduce((total, node) => total + 1 + (node.children ? countNodes(node.children) : 0), 0);
}

async function seedClassifiedCategories() {
  const reset = process.argv.includes("--reset");
  const domains: SeedDomain[] = ["CLASSIFIED", "OWNER_PRODUCT"];

  for (const domain of domains) {
    if (reset) {
      const removed = await clearSeedCategories(domain);
      if (removed > 0) {
        console.log(`Cleared ${removed} previous seed categories for ${domain}.`);
      }
    }

    let inserted = 0;
    let updated = 0;

    for (const root of classifiedCategoryTree) {
      const slug = toSeedSlug(root.slug);
      const existed = Boolean(await findCategoryBySlug(domain, slug));
      await upsertCategoryNode(domain, root, null);
      if (existed) updated += 1;
      else inserted += 1;
    }

    const total = countNodes(classifiedCategoryTree);
    console.log(
      `Seeded ${domain} categories: ${total} nodes (${inserted} new roots, ${updated} updated roots).`,
    );
  }

  console.log("Use GET /api/v1/categories/tree?domain=CLASSIFIED|OWNER_PRODUCT to verify.");
}

seedClassifiedCategories()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding classified categories failed:", error);
    await pool.end();
    process.exit(1);
  });
