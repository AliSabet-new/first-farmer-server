import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { cities, provinces } from "@/config";
import { toPositiveInt } from "@/common/utils/coerce-id";
import {
  escapeLikePattern,
  foldPersianForSearch,
  persianContainsWhere,
  sqlFoldPersianColumn,
} from "@/common/utils/persian-search.utils";
import { ErrorDefinitions } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { runWithForceOriginalSearchAsync } from "@modules/search/query-correction/force-original-context";

import type { CityListQuerySchemaType, PlaceSearchQuerySchemaType } from "@modules/location/location.dto";

type DbClient = DBService["instance"];
type TxClient = Parameters<Parameters<DbClient["transaction"]>[0]>[0];
type DbOrTx = DbClient | TxClient;

export type ResolvedCity = {
  cityId: number;
  cityName: string;
  citySlug: string;
  provinceId: number;
  provinceName: string;
  provinceSlug: string;
};

export type LocationLabel = {
  cityId: number;
  cityName: string;
  provinceId: number;
  provinceName: string;
  label: string;
};

export class LocationService {
  constructor(private readonly db: DBService) {}

  async listProvinces() {
    try {
      return await this.db.instance
        .select({
          id: provinces.id,
          name: provinces.name,
          slug: provinces.slug,
        })
        .from(provinces)
        .where(eq(provinces.isActive, true))
        .orderBy(asc(provinces.sortOrder), asc(provinces.name));
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }

  async listCities({ provinceId }: CityListQuerySchemaType) {
    try {
      const [province] = await this.db.instance
        .select({ id: provinces.id })
        .from(provinces)
        .where(and(eq(provinces.id, provinceId), eq(provinces.isActive, true)))
        .limit(1);

      if (!province) {
        throw new AppError("استان انتخاب‌شده معتبر نیست.", 400);
      }

      return await this.db.instance
        .select({
          id: cities.id,
          name: cities.name,
          slug: cities.slug,
          provinceId: cities.provinceId,
        })
        .from(cities)
        .where(and(eq(cities.provinceId, provinceId), eq(cities.isActive, true)))
        .orderBy(asc(cities.sortOrder), asc(cities.name));
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }

  async searchPlaces(query: PlaceSearchQuerySchemaType) {
    try {
      // City/province names are not marketplace vocab — skip typo rewrite
      // (e.g. «شیراز» must not be rewritten away from the city name).
      return await runWithForceOriginalSearchAsync(() =>
        this.findPlaces(this.db.instance, query.q, query.limit),
      );
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(...ErrorDefinitions.Http.Internal);
    }
  }

  async resolveCity(tx: DbOrTx, cityIdRaw: unknown): Promise<ResolvedCity | null> {
    const cityId = toPositiveInt(cityIdRaw);
    if (cityId == null) return null;

    const [row] = await tx
      .select({
        cityId: cities.id,
        cityName: cities.name,
        citySlug: cities.slug,
        provinceId: provinces.id,
        provinceName: provinces.name,
        provinceSlug: provinces.slug,
      })
      .from(cities)
      .innerJoin(provinces, eq(cities.provinceId, provinces.id))
      .where(and(eq(cities.id, cityId), eq(cities.isActive, true), eq(provinces.isActive, true)))
      .limit(1);

    return row ?? null;
  }

  async resolveCityInProvince(tx: DbOrTx, cityIdRaw: unknown, provinceIdRaw: unknown): Promise<ResolvedCity | null> {
    const cityId = toPositiveInt(cityIdRaw);
    const provinceId = toPositiveInt(provinceIdRaw);
    if (cityId == null || provinceId == null) return null;

    const [row] = await tx
      .select({
        cityId: cities.id,
        cityName: cities.name,
        citySlug: cities.slug,
        provinceId: provinces.id,
        provinceName: provinces.name,
        provinceSlug: provinces.slug,
      })
      .from(cities)
      .innerJoin(provinces, eq(cities.provinceId, provinces.id))
      .where(
        and(
          eq(cities.id, cityId),
          eq(provinces.id, provinceId),
          eq(cities.isActive, true),
          eq(provinces.isActive, true),
        ),
      )
      .limit(1);

    return row ?? null;
  }

  async getLabelsByCityIds(tx: DbOrTx, cityIds: number[]): Promise<Map<number, LocationLabel>> {
    const uniqueIds = [...new Set(cityIds.filter((id) => id > 0))];
    if (uniqueIds.length === 0) return new Map();

    const rows = await tx
      .select({
        cityId: cities.id,
        cityName: cities.name,
        provinceId: provinces.id,
        provinceName: provinces.name,
      })
      .from(cities)
      .innerJoin(provinces, eq(cities.provinceId, provinces.id))
      .where(and(inArray(cities.id, uniqueIds), eq(cities.isActive, true), eq(provinces.isActive, true)));

    const map = new Map<number, LocationLabel>();
    for (const row of rows) {
      map.set(row.cityId, {
        cityId: row.cityId,
        cityName: row.cityName,
        provinceId: row.provinceId,
        provinceName: row.provinceName,
        label: this.formatLabel(row.cityName, row.provinceName),
      });
    }

    return map;
  }

  attachCityLabel<T extends { cityId: number | null }>(row: T, location?: LocationLabel) {
    return {
      ...row,
      cityName: location?.cityName ?? null,
      provinceName: location?.provinceName ?? null,
      locationLabel: location?.label ?? null,
    };
  }

  private formatLabel(cityName: string, provinceName: string): string {
    return `${cityName} - ${provinceName}`;
  }

  private async findPlaces(tx: DbOrTx, q: string | undefined, limit: number): Promise<LocationLabel[]> {
    const term = q?.trim();
    const folded = foldPersianForSearch(term ?? "");
    const where = and(
      eq(cities.isActive, true),
      eq(provinces.isActive, true),
      persianContainsWhere([cities.name, provinces.name], term),
    );

    // Prefer exact / prefix city matches so full names like «شیراز» surface first.
    const cityFolded = sqlFoldPersianColumn(cities.name);
    const escaped = folded ? escapeLikePattern(folded) : "";
    const relevance = folded
      ? sql`(CASE
          WHEN ${cityFolded} = ${folded} THEN 0
          WHEN ${cityFolded} LIKE ${`${escaped}%`} THEN 1
          WHEN ${cityFolded} LIKE ${`%${escaped}%`} THEN 2
          ELSE 3
        END)`
      : sql`3`;

    const rows = await tx
      .select({
        cityId: cities.id,
        cityName: cities.name,
        provinceId: provinces.id,
        provinceName: provinces.name,
      })
      .from(cities)
      .innerJoin(provinces, eq(cities.provinceId, provinces.id))
      .where(where)
      .orderBy(
        asc(relevance),
        asc(provinces.sortOrder),
        asc(provinces.name),
        asc(cities.sortOrder),
        asc(cities.name),
      )
      .limit(limit);

    return rows.map((row) => ({
      cityId: row.cityId,
      cityName: row.cityName,
      provinceId: row.provinceId,
      provinceName: row.provinceName,
      label: this.formatLabel(row.cityName, row.provinceName),
    }));
  }
}

export const locationServiceInstance = new LocationService(dbServiceInstance);
