import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { platformSettings } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, {
  schema: { platformSettings },
  mode: "default",
});

const sampleMapPromo = {
  isActive: true,
  imagePath: "https://picsum.photos/seed/landing-map-promo/800/440",
  linkUrl: "/map",
  ctaLabel: "مشاهده محصولات روی نقشه",
  badgeLabel: "بازار محصولات",
  startsAt: null,
  endsAt: null,
};

async function seedLandingMapPromoSample() {
  const [existing] = await db
    .select({ id: platformSettings.id })
    .from(platformSettings)
    .where(eq(platformSettings.key, "landing_map_promo"))
    .limit(1);

  if (existing) {
    await db
      .update(platformSettings)
      .set({
        value: sampleMapPromo,
        description: "Landing map promo seeded from avalkeshavarz-4",
      })
      .where(eq(platformSettings.key, "landing_map_promo"));
  } else {
    await db.insert(platformSettings).values({
      key: "landing_map_promo",
      value: sampleMapPromo,
      description: "Landing map promo seeded from avalkeshavarz-4",
      updatedBy: null,
    });
  }

  console.log("Seeded landing_map_promo with sample map gif config.");
}

seedLandingMapPromoSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing map promo failed:", error);
    await pool.end();
    process.exit(1);
  });
