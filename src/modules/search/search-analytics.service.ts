import { and, desc, eq, gte, sql } from "drizzle-orm";

import { searchEvents } from "@/config";
import { DBService, dbServiceInstance } from "@/core";

import { normalizeSearchTerm, normalizeSearchTermKey } from "@modules/search/search-suggestions.utils";

export class SearchAnalyticsService {
  constructor(private readonly db: DBService) {}

  async recordSearch(term: string, userId?: number | null) {
    const normalized = normalizeSearchTerm(term);
    if (normalized.length < 2) return;

    await this.db.instance.insert(searchEvents).values({
      term: normalized.slice(0, 100),
      resource: "listings",
      userId: userId ?? null,
    });
  }

  async listTrendingTerms(days: number, limit: number, excludeKeys: Set<string> = new Set()) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const rows = await this.db.instance
      .select({
        term: sql<string>`MIN(${searchEvents.term})`.as("term"),
        searchCount: sql<number>`COUNT(*)`.mapWith(Number).as("searchCount"),
      })
      .from(searchEvents)
      .where(and(eq(searchEvents.resource, "listings"), gte(searchEvents.createdAt, since)))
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
}

export const searchAnalyticsServiceInstance = new SearchAnalyticsService(dbServiceInstance);
