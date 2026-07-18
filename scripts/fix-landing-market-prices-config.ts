/**
 * Aligns `landing_market_prices` so admin «نمایش در لندینگ» works:
 * featuredOnly=true, childCommoditiesOnly=false, hubIds=[] (all hubs).
 */
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { platformSettings } from "@/config/schema/tables";
import { LandingMarketPricesSettingsSchema } from "@modules/platform-settings/platform-settings.registry";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set");

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { platformSettings }, mode: "default" });

async function main() {
  const value = LandingMarketPricesSettingsSchema.parse({
    hubIds: [],
    itemsPerHub: 4,
    featuredOnly: true,
    childCommoditiesOnly: false,
    maxTotalItems: 12,
  });

  const [existing] = await db
    .select({ id: platformSettings.id, value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, "landing_market_prices"))
    .limit(1);

  if (existing) {
    const merged = LandingMarketPricesSettingsSchema.parse({
      ...(typeof existing.value === "object" && existing.value != null ? existing.value : {}),
      featuredOnly: true,
      childCommoditiesOnly: false,
      hubIds: [],
    });
    await db
      .update(platformSettings)
      .set({ value: merged, updatedAt: new Date() })
      .where(eq(platformSettings.id, existing.id));
    console.log("Updated landing_market_prices:", merged);
  } else {
    await db.insert(platformSettings).values({
      key: "landing_market_prices",
      value,
      description: "Landing market prices carousel config",
      updatedBy: null,
    });
    console.log("Inserted landing_market_prices:", value);
  }

  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
