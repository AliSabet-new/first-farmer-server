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

const samplePromoBanners = {
  items: [
    {
      id: "sample-promo-1",
      imagePath: "http://localhost:3000/new-banners/1.webp",
      badgeLabel: "همراه شو",
      contentLines: [
        "با ثبت محصول در",
        "فروش سریع‌تر محصولاتت رو در",
        "اول کشاورز تجربه کن !",
      ],
      highlightText: "اول کشاورز",
      linkUrl: "/download",
      ctaLabel: "دانلود اپلیکیشن",
      sortOrder: 0,
      isActive: true,
      startsAt: null,
      endsAt: null,
    },
    {
      id: "sample-promo-2",
      imagePath: "http://localhost:3000/new-banners/2.webp",
      badgeLabel: "همراه شو",
      contentLines: ["همین حالا", "به جمع کشاورزان", "اول کشاورز بپیوندید"],
      highlightText: "اول کشاورز",
      linkUrl: "/register",
      ctaLabel: "ثبت‌نام رایگان",
      sortOrder: 1,
      isActive: true,
      startsAt: null,
      endsAt: null,
    },
  ],
};

async function seedLandingPromoBannersSample() {
  const [existing] = await db
    .select({
      id: platformSettings.id,
      key: platformSettings.key,
    })
    .from(platformSettings)
    .where(eq(platformSettings.key, "landing_promo_banners"))
    .limit(1);

  if (existing) {
    await db
      .update(platformSettings)
      .set({
        value: samplePromoBanners,
        description: "Sample landing promo banners seeded from avalkeshavarz-4 assets",
      })
      .where(eq(platformSettings.key, "landing_promo_banners"));
  } else {
    await db.insert(platformSettings).values({
      key: "landing_promo_banners",
      value: samplePromoBanners,
      description: "Sample landing promo banners seeded from avalkeshavarz-4 assets",
      updatedBy: null,
    });
  }

  console.log("Seeded landing_promo_banners with 2 sample items.");
}

seedLandingPromoBannersSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing promo banners failed:", error);
    await pool.end();
    process.exit(1);
  });
