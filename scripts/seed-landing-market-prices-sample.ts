/**
 * Seed landing market prices onto currently active hubs.
 * Landing shows only featured child commodities that have min/max snapshots.
 *
 * Usage: bun scripts/seed-landing-market-prices-sample.ts
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import {
  marketHubs,
  marketHubTrackedItems,
  marketPriceSnapshots,
  platformSettings,
  priceCommodities,
} from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: {
    marketHubs,
    priceCommodities,
    marketHubTrackedItems,
    marketPriceSnapshots,
    platformSettings,
  },
  mode: "default",
});

const today = new Date();
const oneWeekAgo = new Date(today);
oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
const twoWeeksAgo = new Date(today);
twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
const threeWeeksAgo = new Date(today);
threeWeeksAgo.setDate(threeWeeksAgo.getDate() - 21);

const PARENTS = [
  { name: "میوه", slug: "sample-parent-fruit" },
  { name: "سبزی", slug: "sample-parent-veg" },
] as const;

const CHILDREN = [
  { name: "سیب درختی", slug: "sample-apple", icon: "/photos/apple.png", parentSlug: "sample-parent-fruit", min: 45000, max: 52000, ref: 48500, prevMin: 43000, prevMax: 50000, prevRef: 46500 },
  { name: "پرتقال", slug: "sample-orange", icon: "/photos/orange.png", parentSlug: "sample-parent-fruit", min: 38000, max: 44000, ref: 41000, prevMin: 39000, prevMax: 45000, prevRef: 42000 },
  { name: "گوجه فرنگی", slug: "sample-tomato", icon: "/photos/tomato.png", parentSlug: "sample-parent-veg", min: 22000, max: 28000, ref: 25000, prevMin: 24000, prevMax: 30000, prevRef: 27000 },
  { name: "خیار", slug: "sample-cucumber", icon: "/photos/cucumber.png", parentSlug: "sample-parent-veg", min: 18000, max: 24000, ref: 21000, prevMin: 17000, prevMax: 23000, prevRef: 20000 },
] as const;

async function ensureCommodity(input: {
  name: string;
  slug: string;
  parentId: number | null;
  icon?: string | null;
  sortOrder?: number;
}) {
  const [existing] = await db
    .select({ id: priceCommodities.id })
    .from(priceCommodities)
    .where(eq(priceCommodities.slug, input.slug))
    .limit(1);

  if (existing) {
    await db
      .update(priceCommodities)
      .set({
        name: input.name,
        parentId: input.parentId,
        icon: input.icon ?? null,
        unit: "KG",
        isActive: true,
        deletedAt: null,
        sortOrder: input.sortOrder ?? 0,
      })
      .where(eq(priceCommodities.id, existing.id));
    return existing.id;
  }

  const [inserted] = await db
    .insert(priceCommodities)
    .values({
      name: input.name,
      slug: input.slug,
      parentId: input.parentId,
      icon: input.icon ?? null,
      unit: "KG",
      sortOrder: input.sortOrder ?? 0,
      isActive: true,
    })
    .$returningId();

  return inserted.id;
}

async function ensureTracked(hubId: number, commodityId: number, displayOrder: number) {
  const [existing] = await db
    .select({ id: marketHubTrackedItems.id })
    .from(marketHubTrackedItems)
    .where(
      and(
        eq(marketHubTrackedItems.hubId, hubId),
        eq(marketHubTrackedItems.commodityId, commodityId),
        isNull(marketHubTrackedItems.variantId),
      ),
    )
    .limit(1);

  if (existing) {
    await db
      .update(marketHubTrackedItems)
      .set({ displayOrder, isFeatured: true })
      .where(eq(marketHubTrackedItems.id, existing.id));
    return;
  }

  await db.insert(marketHubTrackedItems).values({
    hubId,
    commodityId,
    variantId: null,
    displayOrder,
    isFeatured: true,
  });
}

async function ensureSnapshot(input: {
  hubId: number;
  commodityId: number;
  minPrice: number | null;
  maxPrice: number | null;
  referencePrice: number | null;
  effectiveDate: Date;
}) {
  const dateStr = input.effectiveDate.toISOString().slice(0, 10);

  const [existing] = await db
    .select({ id: marketPriceSnapshots.id })
    .from(marketPriceSnapshots)
    .where(
      and(
        eq(marketPriceSnapshots.hubId, input.hubId),
        eq(marketPriceSnapshots.commodityId, input.commodityId),
        isNull(marketPriceSnapshots.variantId),
        eq(marketPriceSnapshots.effectiveDate, dateStr),
      ),
    )
    .limit(1);

  const values = {
    minPrice: String(input.minPrice ?? 0),
    maxPrice: String(input.maxPrice ?? 0),
    referencePrice: input.referencePrice == null ? null : String(input.referencePrice),
    changePercent: null,
    source: "MANUAL" as const,
  };

  if (existing) {
    await db.update(marketPriceSnapshots).set(values).where(eq(marketPriceSnapshots.id, existing.id));
    return;
  }

  await db.insert(marketPriceSnapshots).values({
    hubId: input.hubId,
    commodityId: input.commodityId,
    variantId: null,
    effectiveDate: dateStr,
    ...values,
  });
}

async function seedLandingMarketPricesSample() {
  let hubs = await db
    .select({ id: marketHubs.id, name: marketHubs.name })
    .from(marketHubs)
    .where(and(eq(marketHubs.isActive, true), isNull(marketHubs.deletedAt)));

  if (hubs.length === 0) {
    const defaults = [
      { name: "تهران", slug: "sample-hub-tehran", sortOrder: 0 },
      { name: "شیراز", slug: "sample-hub-shiraz", sortOrder: 1 },
    ];

    for (const hub of defaults) {
      const [existing] = await db
        .select({ id: marketHubs.id })
        .from(marketHubs)
        .where(eq(marketHubs.slug, hub.slug))
        .limit(1);

      if (existing) {
        await db
          .update(marketHubs)
          .set({ name: hub.name, isActive: true, deletedAt: null, sortOrder: hub.sortOrder })
          .where(eq(marketHubs.id, existing.id));
        hubs.push({ id: existing.id, name: hub.name });
        continue;
      }

      const [inserted] = await db.insert(marketHubs).values({ ...hub, isActive: true }).$returningId();
      hubs.push({ id: inserted.id, name: hub.name });
    }
  }

  const parentIdBySlug = new Map<string, number>();
  for (const [index, parent] of PARENTS.entries()) {
    const id = await ensureCommodity({
      name: parent.name,
      slug: parent.slug,
      parentId: null,
      sortOrder: index,
    });
    parentIdBySlug.set(parent.slug, id);
  }

  const childIds: number[] = [];
  for (const [index, child] of CHILDREN.entries()) {
    const parentId = parentIdBySlug.get(child.parentSlug);
    if (parentId == null) throw new Error(`Missing parent for ${child.slug}`);

    const id = await ensureCommodity({
      name: child.name,
      slug: child.slug,
      parentId,
      icon: child.icon,
      sortOrder: index,
    });
    childIds.push(id);
  }

  for (const hub of hubs) {
    for (const [index, commodityId] of childIds.entries()) {
      await ensureTracked(hub.id, commodityId, index);

      const prices = CHILDREN[index]!;
      if (prices.slug === "sample-tomato") {
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: 220000, maxPrice: 250000, referencePrice: 235000, effectiveDate: today });
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: null, maxPrice: null, referencePrice: null, effectiveDate: oneWeekAgo });
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: 130000, maxPrice: 150000, referencePrice: 140000, effectiveDate: twoWeeksAgo });
      } else if (prices.slug === "sample-cucumber") {
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: 165000, maxPrice: 180000, referencePrice: 172500, effectiveDate: today });
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: 140000, maxPrice: 150000, referencePrice: 145000, effectiveDate: oneWeekAgo });
      } else if (prices.slug === "sample-orange") {
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: null, maxPrice: null, referencePrice: null, effectiveDate: today });
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: 360000, maxPrice: 420000, referencePrice: 390000, effectiveDate: oneWeekAgo });
      } else {
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: 220000, maxPrice: 250000, referencePrice: 235000, effectiveDate: today });
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: null, maxPrice: null, referencePrice: null, effectiveDate: oneWeekAgo });
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: null, maxPrice: null, referencePrice: null, effectiveDate: twoWeeksAgo });
        await ensureSnapshot({ hubId: hub.id, commodityId, minPrice: null, maxPrice: null, referencePrice: null, effectiveDate: threeWeeksAgo });
      }
    }
  }

  const hubIds = hubs.map((hub) => hub.id);
  const landingConfig = {
    hubIds: [] as number[],
    itemsPerHub: 4,
    featuredOnly: true,
    childCommoditiesOnly: false,
    maxTotalItems: 12,
  };

  const [existingSetting] = await db
    .select({ id: platformSettings.id })
    .from(platformSettings)
    .where(eq(platformSettings.key, "landing_market_prices"))
    .limit(1);

  if (existingSetting) {
    await db
      .update(platformSettings)
      .set({ value: landingConfig })
      .where(eq(platformSettings.key, "landing_market_prices"));
  } else {
    await db.insert(platformSettings).values({
      key: "landing_market_prices",
      value: landingConfig,
      description: "Landing market prices carousel config",
      updatedBy: null,
    });
  }

  // Soft-disable leftover sample hubs that are not in the active set (optional cleanup of old inactive clutter not needed)
  console.log(
    `Seeded market-price scenarios for hubs [${hubIds.join(", ")}] with ${childIds.length} commodities (weekly, supply-demand fallback, no-baseline, and current supply-demand).`,
  );
}

seedLandingMarketPricesSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing market prices failed:", error);
    await pool.end();
    process.exit(1);
  });
