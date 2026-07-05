import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { platformSettings } from "@/config/schema/tables";
import {
  DEFAULT_SEARCH_SUGGESTION_ITEMS,
  SearchSuggestionsSettingsSchema,
  parsePlatformSettingValue,
} from "@modules/platform-settings/platform-settings.registry";
import { normalizeSearchTermKey } from "@modules/search/search-suggestions.utils";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { platformSettings }, mode: "default" });

async function seedSearchSuggestionsSample() {
  const [existing] = await db
    .select({
      id: platformSettings.id,
      value: platformSettings.value,
    })
    .from(platformSettings)
    .where(eq(platformSettings.key, "search_suggestions"))
    .limit(1);

  const current = existing
    ? parsePlatformSettingValue("search_suggestions", existing.value)
    : SearchSuggestionsSettingsSchema.parse({});

  const existingKeys = new Set(current.items.map((item) => normalizeSearchTermKey(item.term)));
  const items = [...current.items];

  for (const defaultItem of DEFAULT_SEARCH_SUGGESTION_ITEMS) {
    const key = normalizeSearchTermKey(defaultItem.term);
    if (existingKeys.has(key)) continue;

    items.push(defaultItem);
    existingKeys.add(key);
  }

  const next = SearchSuggestionsSettingsSchema.parse({
    ...current,
    maxDisplay: 6,
    items,
  });

  if (existing) {
    await db
      .update(platformSettings)
      .set({
        value: next,
        description: "Default search suggestions (6 popular terms)",
      })
      .where(eq(platformSettings.key, "search_suggestions"));
  } else {
    await db.insert(platformSettings).values({
      key: "search_suggestions",
      value: next,
      description: "Default search suggestions (6 popular terms)",
      updatedBy: null,
    });
  }

  const activeCount = next.items.filter((item) => item.isActive).length;
  console.log(`Seeded search_suggestions with ${activeCount} active item(s), maxDisplay=${next.maxDisplay}.`);
}

seedSearchSuggestionsSample()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seeding search suggestions failed:", error);
    await pool.end();
    process.exit(1);
  });
