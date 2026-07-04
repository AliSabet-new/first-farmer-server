import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { platformSettings } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { platformSettings }, mode: "default" });

const sampleBanners = {
  items: [
    {
      id: "sample-hero-1",
      title: "نمونه بنر هدر (avalkeshavarz-4)",
      imagePath: "http://localhost:3000/new-banner/first_banner2.jpg",
      placement: "hero",
      linkUrl: "/map",
      linkTargetType: "URL",
      linkTargetId: null,
      sortOrder: 0,
      isActive: true,
      startsAt: null,
      endsAt: null,
    },
    {
      id: "sample-footer-1",
      title: "نمونه بنر فوتر (avalkeshavarz-4)",
      imagePath: "http://localhost:3000/new-banners/1.webp",
      placement: "footer",
      linkUrl: "/download",
      linkTargetType: "URL",
      linkTargetId: null,
      sortOrder: 0,
      isActive: true,
      startsAt: null,
      endsAt: null,
    },
  ],
};

async function seedLandingBannersSample() {
  const [existing] = await db
    .select({
      id: platformSettings.id,
      key: platformSettings.key,
    })
    .from(platformSettings)
    .where(eq(platformSettings.key, "landing_banners"))
    .limit(1);

  if (existing) {
    await db
      .update(platformSettings)
      .set({
        value: sampleBanners,
        description: "Sample landing banners seeded from avalkeshavarz-4 assets",
      })
      .where(eq(platformSettings.key, "landing_banners"));
  } else {
    await db.insert(platformSettings).values({
      key: "landing_banners",
      value: sampleBanners,
      description: "Sample landing banners seeded from avalkeshavarz-4 assets",
      updatedBy: null,
    });
  }

  console.log("Seeded landing_banners with 2 sample items.");
}

seedLandingBannersSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing banners failed:", error);
    await pool.end();
    process.exit(1);
  });
