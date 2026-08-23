import { and, desc, gte, inArray, sql } from "drizzle-orm";

import { searchEvents } from "@/config";
import { MARKETPLACE_SEARCH_EVENT_RESOURCES } from "@/config/schema/enums";
import type { SearchEventResource } from "@/config/schema/enums";
import { DBService, dbServiceInstance } from "@/core";

import { normalizeSearchTerm, normalizeSearchTermKey } from "@modules/search/search-suggestions.utils";

export type SearchAnalyticsResource = Extract<SearchEventResource, "classified" | "owner_product">;

export type HotSearchTermRow = {
  term: string;
  searchCount: number;
  score: number;
  primaryResource: SearchAnalyticsResource;
};

const MS_DAY = 24 * 60 * 60 * 1000;

/** Recent demand is weighted higher so yesterday's spike beats last month's leftovers. */
const HOT_WEIGHT_1D = 4;
const HOT_WEIGHT_7D = 2;
const HOT_WEIGHT_WINDOW = 1;

export class SearchAnalyticsService {
  constructor(private readonly db: DBService) {}

  async recordSearch(
    term: string,
    resources: SearchAnalyticsResource | SearchAnalyticsResource[],
    userId?: number | null,
  ) {
    const normalized = normalizeSearchTerm(term);
    if (normalized.length < 2) return;

    const uniqueResources = [...new Set(Array.isArray(resources) ? resources : [resources])];
    if (uniqueResources.length === 0) return;

    await this.db.instance.insert(searchEvents).values(
      uniqueResources.map((resource) => ({
        term: normalized.slice(0, 100),
        resource,
        userId: userId ?? null,
      })),
    );
  }

  async listTrendingTerms(days: number, limit: number, excludeKeys: Set<string> = new Set()) {
    const since = new Date(Date.now() - days * MS_DAY);

    const rows = await this.db.instance
      .select({
        term: sql<string>`MIN(${searchEvents.term})`.as("term"),
        searchCount: sql<number>`COUNT(*)`.mapWith(Number).as("searchCount"),
      })
      .from(searchEvents)
      .where(
        and(
          inArray(searchEvents.resource, [...MARKETPLACE_SEARCH_EVENT_RESOURCES]),
          gte(searchEvents.createdAt, since),
        ),
      )
      .groupBy(sql`LOWER(TRIM(${searchEvents.term}))`)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(Math.max(limit * 3, limit));

    const results: { term: string; searchCount: number }[] = [];

    for (const row of rows) {
      const term = normalizeSearchTerm(row.term);
      if (!term) continue;

      const key = normalizeSearchTermKey(term);
      if (excludeKeys.has(key)) continue;

      results.push({ term, searchCount: row.searchCount });
      if (results.length >= limit) break;
    }

    return results;
  }

  /**
   * Hot marketplace search terms ranked by time-decayed demand.
   * score = 4*last24h + 2*last7d + 1*windowTotal (window = `days`).
   */
  async listHotSearchTerms(
    days: number,
    limit: number,
    excludeKeys: Set<string> = new Set(),
  ): Promise<HotSearchTermRow[]> {
    const windowDays = Math.max(1, Math.min(days, 90));
    const now = Date.now();
    const since = new Date(now - windowDays * MS_DAY);
    const since1d = new Date(now - MS_DAY);
    const since7d = new Date(now - Math.min(7, windowDays) * MS_DAY);

    const rows = await this.db.instance
      .select({
        term: sql<string>`MIN(${searchEvents.term})`.as("term"),
        resource: searchEvents.resource,
        count1d: sql<number>`SUM(CASE WHEN ${searchEvents.createdAt} >= ${since1d} THEN 1 ELSE 0 END)`
          .mapWith(Number)
          .as("count1d"),
        count7d: sql<number>`SUM(CASE WHEN ${searchEvents.createdAt} >= ${since7d} THEN 1 ELSE 0 END)`
          .mapWith(Number)
          .as("count7d"),
        searchCount: sql<number>`COUNT(*)`.mapWith(Number).as("searchCount"),
      })
      .from(searchEvents)
      .where(
        and(
          inArray(searchEvents.resource, [...MARKETPLACE_SEARCH_EVENT_RESOURCES]),
          gte(searchEvents.createdAt, since),
        ),
      )
      .groupBy(sql`LOWER(TRIM(${searchEvents.term}))`, searchEvents.resource);

    const byTerm = new Map<
      string,
      {
        term: string;
        classified: number;
        ownerProduct: number;
        listings: number;
        count1d: number;
        count7d: number;
      }
    >();

    for (const row of rows) {
      const term = normalizeSearchTerm(row.term);
      if (!term || term.length < 2) continue;

      const key = normalizeSearchTermKey(term);
      if (excludeKeys.has(key)) continue;

      const current = byTerm.get(key) ?? {
        term,
        classified: 0,
        ownerProduct: 0,
        listings: 0,
        count1d: 0,
        count7d: 0,
      };

      current.count1d += row.count1d;
      current.count7d += row.count7d;

      if (row.resource === "owner_product") current.ownerProduct += row.searchCount;
      else if (row.resource === "classified") current.classified += row.searchCount;
      else current.listings += row.searchCount;

      byTerm.set(key, current);
    }

    return [...byTerm.values()]
      .map((row) => {
        const searchCount = row.classified + row.ownerProduct + row.listings;
        const score =
          row.count1d * HOT_WEIGHT_1D + row.count7d * HOT_WEIGHT_7D + searchCount * HOT_WEIGHT_WINDOW;
        const primaryResource: SearchAnalyticsResource =
          row.ownerProduct > row.classified ? "owner_product" : "classified";
        return { term: row.term, searchCount, score, primaryResource };
      })
      .filter((row) => row.searchCount > 0 && row.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.searchCount - a.searchCount ||
          a.term.localeCompare(b.term, "fa"),
      )
      .slice(0, limit);
  }

  /** Permanently removes stored search events for a term (admin moderation). */
  async purgeTerm(term: string) {
    const normalized = normalizeSearchTerm(term);
    if (!normalized) return { term: "", deleted: 0 };

    const key = normalizeSearchTermKey(normalized);
    const result = await this.db.instance
      .delete(searchEvents)
      .where(
        and(
          inArray(searchEvents.resource, [...MARKETPLACE_SEARCH_EVENT_RESOURCES]),
          sql`LOWER(TRIM(${searchEvents.term})) = ${key}`,
        ),
      );

    return {
      term: normalized,
      deleted: Number(result[0]?.affectedRows ?? 0),
    };
  }
}

export const searchAnalyticsServiceInstance = new SearchAnalyticsService(dbServiceInstance);
