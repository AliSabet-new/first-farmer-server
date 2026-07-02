import { count } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { join } from "path";
import mysql from "mysql2/promise";

import { cities, provinces } from "@/config/schema/tables";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const pool = mysql.createPool(databaseUrl);
const db = drizzle(pool, { schema: { cities, provinces }, mode: "default" });

const IRAN_GEO_DATA_BASE =
  "https://raw.githubusercontent.com/saeednikookalam/Iran-Province/master/json";

const PROVINCES_URL = `${IRAN_GEO_DATA_BASE}/provinces.json`;
const CITIES_URL = `${IRAN_GEO_DATA_BASE}/cities.json`;

const DATA_DIR = join(import.meta.dir, "data", "iran");
const PROVINCES_FILE = join(DATA_DIR, "provinces.json");
const CITIES_FILE = join(DATA_DIR, "cities.json");

const EXPECTED_PROVINCE_COUNT = 31;
const EXPECTED_CITY_COUNT = 1130;
const CITY_BATCH_SIZE = 250;

type SourceProvince = {
  id: number;
  name: string;
  slug: string;
};

type SourceCity = {
  id: number;
  name: string;
  slug: string;
  province_id: number;
  lat?: string;
  long?: string;
};

type DbClient = Pick<typeof db, "select" | "insert" | "delete">;

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, 100);
}

function normalizeSlug(value: string, fallback: string): string {
  const slug = (value || fallback).trim().slice(0, 100);
  return slug || fallback;
}

function isNumberedCityVariant(name: string): boolean {
  return /\d/.test(name.trim());
}

function canonicalCityName(name: string): string {
  return normalizeName(name)
    .replace(/\s+\d+$/, "")
    .replace(/\d+$/, "");
}

function uniqueSlug(base: string, used: Set<string>): string {
  const normalizedBase = base.slice(0, 100);

  if (!used.has(normalizedBase)) {
    used.add(normalizedBase);
    return normalizedBase;
  }

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${normalizedBase.slice(0, 95)}-${suffix}`.slice(0, 100);
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }

  throw new Error(`Could not generate a unique slug for "${base}"`);
}

function dedupeSourceCities(sourceCities: SourceCity[]): SourceCity[] {
  const grouped = new Map<string, SourceCity[]>();

  for (const city of sourceCities) {
    const key = `${city.province_id}|${canonicalCityName(city.name)}`;
    const bucket = grouped.get(key) ?? [];
    bucket.push(city);
    grouped.set(key, bucket);
  }

  const deduped: SourceCity[] = [];

  for (const bucket of grouped.values()) {
    if (bucket.length === 1) {
      deduped.push({
        ...bucket[0]!,
        name: canonicalCityName(bucket[0]!.name),
      });
      continue;
    }

    const preferred =
      bucket.find((city) => !isNumberedCityVariant(city.name)) ??
      bucket.find((city) => normalizeName(city.name) === canonicalCityName(city.name)) ??
      bucket[0]!;

    deduped.push({
      ...preferred,
      name: canonicalCityName(preferred.name),
    });
  }

  deduped.sort((a, b) => {
    if (a.province_id !== b.province_id) return a.province_id - b.province_id;
    return a.name.localeCompare(b.name, "fa");
  });

  return deduped;
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }

  return response.json() as Promise<T>;
}

async function readJsonFile<T>(path: string): Promise<T> {
  const file = Bun.file(path);
  if (!(await file.exists())) {
    throw new Error(`Missing seed data file: ${path}`);
  }

  return file.json() as Promise<T>;
}

async function loadLocationData(refresh: boolean) {
  if (refresh) {
    console.log("Refreshing local Iran geo data from saeednikookalam/Iran-Province...");
    const [sourceProvinces, sourceCities] = await Promise.all([
      fetchJson<SourceProvince[]>(PROVINCES_URL),
      fetchJson<SourceCity[]>(CITIES_URL),
    ]);

    await Bun.write(PROVINCES_FILE, JSON.stringify(sourceProvinces, null, 2));
    await Bun.write(CITIES_FILE, JSON.stringify(dedupeSourceCities(sourceCities), null, 2));

    return {
      sourceProvinces,
      sourceCities: dedupeSourceCities(sourceCities),
    };
  }

  const sourceCities = await readJsonFile<SourceCity[]>(CITIES_FILE);

  return {
    sourceProvinces: await readJsonFile<SourceProvince[]>(PROVINCES_FILE),
    sourceCities: dedupeSourceCities(sourceCities),
  };
}

async function getLocationCounts(client: DbClient = db) {
  const [provinceRow] = await client.select({ value: count() }).from(provinces);
  const [cityRow] = await client.select({ value: count() }).from(cities);

  return {
    provinceCount: provinceRow?.value ?? 0,
    cityCount: cityRow?.value ?? 0,
  };
}

async function resetLocations(client: DbClient = db) {
  await client.delete(cities);
  await client.delete(provinces);
  console.log("Cleared existing provinces and cities.");
}

async function buildProvinceIdMap(client: DbClient, sourceProvinces: SourceProvince[]) {
  const dbProvinces = await client
    .select({
      id: provinces.id,
      name: provinces.name,
      slug: provinces.slug,
    })
    .from(provinces);

  const bySlug = new Map(dbProvinces.map((row) => [row.slug, row.id]));
  const byName = new Map(dbProvinces.map((row) => [row.name, row.id]));

  const provinceIdMap = new Map<number, number>();

  for (const sourceProvince of sourceProvinces) {
    const slug = normalizeSlug(sourceProvince.slug, `province-${sourceProvince.id}`);
    const name = normalizeName(sourceProvince.name);
    const dbId = bySlug.get(slug) ?? byName.get(name);

    if (!dbId) {
      throw new Error(`Province "${sourceProvince.name}" exists in source data but not in the database.`);
    }

    provinceIdMap.set(sourceProvince.id, dbId);
  }

  return provinceIdMap;
}

function buildCityRows(sourceCities: SourceCity[], provinceIdMap: Map<number, number>) {
  const usedSlugsByProvince = new Map<number, Set<string>>();

  return sourceCities.map((sourceCity, index) => {
    const provinceId = provinceIdMap.get(sourceCity.province_id);
    if (!provinceId) {
      throw new Error(`Unknown province_id ${sourceCity.province_id} for city "${sourceCity.name}".`);
    }

    if (!usedSlugsByProvince.has(provinceId)) {
      usedSlugsByProvince.set(provinceId, new Set());
    }

    const usedSlugs = usedSlugsByProvince.get(provinceId)!;
    const slug = uniqueSlug(normalizeSlug(sourceCity.slug, `city-${sourceCity.id}`), usedSlugs);

    return {
      provinceId,
      name: normalizeName(sourceCity.name),
      slug,
      sortOrder: index + 1,
      isActive: true,
    };
  });
}

async function seedLocations() {
  const refresh = process.argv.includes("--refresh");
  const resetLocationsFlag = process.argv.includes("--reset-locations");

  console.log(
    refresh
      ? "Loading Iran provinces and cities (refresh from remote)..."
      : "Loading Iran provinces and cities from bundled seed data...",
  );

  const { sourceProvinces, sourceCities } = await loadLocationData(refresh);

  if (sourceProvinces.length !== EXPECTED_PROVINCE_COUNT) {
    throw new Error(`Expected ${EXPECTED_PROVINCE_COUNT} provinces, received ${sourceProvinces.length}.`);
  }

  if (sourceCities.length !== EXPECTED_CITY_COUNT) {
    throw new Error(`Expected ${EXPECTED_CITY_COUNT} cities, received ${sourceCities.length}.`);
  }

  let { provinceCount, cityCount } = await getLocationCounts();
  const alreadySeeded = provinceCount >= EXPECTED_PROVINCE_COUNT && cityCount >= EXPECTED_CITY_COUNT;
  const hasStaleSeed = provinceCount > 0 && cityCount !== EXPECTED_CITY_COUNT;

  if (hasStaleSeed && !resetLocationsFlag) {
    throw new Error(
      `Found ${cityCount} cities (expected ${EXPECTED_CITY_COUNT}). ` +
        "Run `bun run db:seed -- --reset-locations` to replace old location data.",
    );
  }

  if (alreadySeeded && !resetLocationsFlag) {
    console.log(`Locations already seeded (${provinceCount} provinces, ${cityCount} cities). Skipping.`);
    return;
  }

  if (resetLocationsFlag && provinceCount > 0) {
    try {
      await resetLocations();
    } catch (error) {
      throw new Error(
        "Could not reset locations because other records reference them. " +
          "Remove dependent listings/vendors first, then retry.",
        { cause: error },
      );
    }

    provinceCount = 0;
    cityCount = 0;
  }

  if (provinceCount > 0 && provinceCount < EXPECTED_PROVINCE_COUNT) {
    throw new Error(
      `Found ${provinceCount} provinces (expected 0 or ${EXPECTED_PROVINCE_COUNT}). ` +
        "Run with --reset-locations or resolve partial data manually.",
    );
  }

  await db.transaction(async (tx) => {
    if (provinceCount === 0) {
      const sorted = [...sourceProvinces].sort((a, b) => a.name.localeCompare(b.name, "fa"));
      const usedSlugs = new Set<string>();
      const rows = sorted.map((sourceProvince, index) => ({
        name: normalizeName(sourceProvince.name),
        slug: uniqueSlug(normalizeSlug(sourceProvince.slug, `province-${sourceProvince.id}`), usedSlugs),
        sortOrder: index + 1,
        isActive: true,
      }));

      await tx.insert(provinces).values(rows);
      console.log(`Inserted ${rows.length} provinces.`);
    }

    if (cityCount === 0) {
      const provinceIdMap = await buildProvinceIdMap(tx, sourceProvinces);
      const rows = buildCityRows(sourceCities, provinceIdMap);

      for (let offset = 0; offset < rows.length; offset += CITY_BATCH_SIZE) {
        const batch = rows.slice(offset, offset + CITY_BATCH_SIZE);
        await tx.insert(cities).values(batch);
        console.log(`Inserted cities ${offset + 1}-${offset + batch.length} of ${rows.length}.`);
      }
    }
  });

  const finalCounts = await getLocationCounts();
  console.log(`Seed complete: ${finalCounts.provinceCount} provinces, ${finalCounts.cityCount} cities.`);
}

seedLocations()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error("Seed failed:", error);
    await pool.end();
    process.exit(1);
  });
