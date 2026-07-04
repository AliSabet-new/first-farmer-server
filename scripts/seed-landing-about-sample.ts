import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { platformSettings } from "@/config/schema/tables";
import { DEFAULT_LANDING_ABOUT_BODY } from "@/modules/platform-settings/platform-settings.registry";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { platformSettings }, mode: "default" });

const sampleAbout = {
  isActive: true,
  outerImagePath: "http://localhost:3000/new-banners/vpn3.webp",
  title: "اول کشاورز ؛",
  subtitle: "پلتفرمی برای امروز، راهکاری برای آینده",
  body: DEFAULT_LANDING_ABOUT_BODY,
  startsAt: null,
  endsAt: null,
};

async function seedLandingAboutSample() {
  const [existing] = await db
    .select({
      id: platformSettings.id,
      key: platformSettings.key,
    })
    .from(platformSettings)
    .where(eq(platformSettings.key, "landing_about"))
    .limit(1);

  if (existing) {
    await db
      .update(platformSettings)
      .set({
        value: sampleAbout,
        description: "Landing about section seeded from avalkeshavarz-4",
      })
      .where(eq(platformSettings.key, "landing_about"));
  } else {
    await db.insert(platformSettings).values({
      key: "landing_about",
      value: sampleAbout,
      description: "Landing about section seeded from avalkeshavarz-4",
      updatedBy: null,
    });
  }

  console.log("Seeded landing_about with sample content.");
}

seedLandingAboutSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding landing about failed:", error);
    await pool.end();
    process.exit(1);
  });
