import { eq } from "drizzle-orm";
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
const yesterday = new Date(today);
yesterday.setDate(yesterday.getDate() - 1);

async function seedLandingMarketPricesSample() {
  const parentCommodityIds: number[] = [];

  for (const name of ["میوه", "سبزی"]) {
    const [inserted] = await db
      .insert(priceCommodities)
      .values({
        name,
        slug: `sample-parent-${name}`,
        parentId: null,
        unit: "KG",
        sortOrder: 0,
        isActive: true,
      })
      .$returningId();

    parentCommodityIds.push(inserted.id);
  }

  const childCommodities = [
    { name: "سیب درختی", slug: "sample-apple", icon: "/photos/apple.png", parentIndex: 0 },
    { name: "پرتقال", slug: "sample-orange", icon: "/photos/orange.png", parentIndex: 0 },
    { name: "گوجه فرنگی", slug: "sample-tomato", icon: "/photos/tomato.png", parentIndex: 1 },
    { name: "خیار", slug: "sample-cucumber", icon: "/photos/cucumber.png", parentIndex: 1 },
  ];

  const commodityIds: number[] = [];

  for (const item of childCommodities) {
    const [inserted] = await db
      .insert(priceCommodities)
      .values({
        name: item.name,
        slug: item.slug,
        parentId: parentCommodityIds[item.parentIndex],
        icon: item.icon,
        unit: "KG",
        sortOrder: 0,
        isActive: true,
      })
      .$returningId();

    commodityIds.push(inserted.id);
  }

  const hubNames = ["تهران", "اصفهان", "شیراز"];
  const hubIds: number[] = [];

  for (const [index, name] of hubNames.entries()) {
    const [inserted] = await db
      .insert(marketHubs)
      .values({
        name,
        slug: `sample-hub-${name}`,
        sortOrder: index,
        isActive: true,
      })
      .$returningId();

    hubIds.push(inserted.id);
  }

  for (const hubId of hubIds) {
    for (const [index, commodityId] of commodityIds.entries()) {
      await db.insert(marketHubTrackedItems).values({
        hubId,
        commodityId,
        variantId: null,
        displayOrder: index,
        isFeatured: true,
      });
    }
  }

  const priceMatrix = [
    { min: 45000, max: 52000, ref: 48500, prevMin: 43000, prevMax: 50000, prevRef: 46500 },
    { min: 38000, max: 44000, ref: 41000, prevMin: 39000, prevMax: 45000, prevRef: 42000 },
    { min: 22000, max: 28000, ref: 25000, prevMin: 24000, prevMax: 30000, prevRef: 27000 },
    { min: 18000, max: 24000, ref: 21000, prevMin: 17000, prevMax: 23000, prevRef: 20000 },
  ];

  for (const hubId of hubIds) {
    for (const [index, commodityId] of commodityIds.entries()) {
      const prices = priceMatrix[index]!;

      await db.insert(marketPriceSnapshots).values({
        hubId,
        commodityId,
        variantId: null,
        minPrice: String(prices.min),
        maxPrice: String(prices.max),
        referencePrice: String(prices.ref),
        effectiveDate: today,
        source: "MANUAL",
      });

      await db.insert(marketPriceSnapshots).values({
        hubId,
        commodityId,
        variantId: null,
        minPrice: String(prices.prevMin),
        maxPrice: String(prices.prevMax),
        referencePrice: String(prices.prevRef),
        effectiveDate: yesterday,
        source: "MANUAL",
      });
    }
  }

  const landingConfig = {
    hubIds,
    itemsPerHub: 4,
    featuredOnly: true,
    childCommoditiesOnly: true,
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

  console.log(`Seeded ${hubIds.length} hubs, ${commodityIds.length} commodities, and landing_market_prices config.`);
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
