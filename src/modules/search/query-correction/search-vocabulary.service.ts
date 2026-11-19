import { desc, isNull, sql } from "drizzle-orm";

import {
  compactPersianSearchKey,
  normalizePersianSearchQuery,
} from "@/common/utils/persian-search.utils";
import {
  categories,
  classifiedListings,
  ownerProductRegistrations,
  priceCommodities,
  productSupplierListings,
  searchEvents,
} from "@/config";
import { DBService, dbServiceInstance } from "@/core";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { SEARCH_CORRECTION_CONFIG } from "@modules/search/query-correction/search-correction.config";
import type { VocabEntry } from "@modules/search/query-correction/search-correction.types";
import {
  createEmptyVocabSnapshot,
  getVocabSnapshot,
  setVocabRefresher,
  setVocabSnapshot,
} from "@modules/search/query-correction/vocab-snapshot.store";

export class SearchVocabularyService {
  private refreshPromise: Promise<void> | null = null;

  constructor(private readonly db: DBService) {}

  getSnapshot() {
    return getVocabSnapshot();
  }

  /** Fire-and-forget refresh when TTL expired. */
  ensureFresh(): void {
    const snapshot = getVocabSnapshot();
    const age = Date.now() - snapshot.loadedAt;
    if (age < SEARCH_CORRECTION_CONFIG.vocabTtlMs && snapshot.loadedAt > 0) {
      return;
    }
    if (this.refreshPromise) return;
    this.refreshPromise = this.refresh()
      .catch((error) => {
        console.error("Search vocabulary refresh failed:", error);
      })
      .finally(() => {
        this.refreshPromise = null;
      });
  }

  async refresh(): Promise<void> {
    const byFolded = new Map<string, VocabEntry>();
    const byCompact = new Map<string, VocabEntry>();

    const upsert = (displayRaw: string, frequency = 1) => {
      const display = displayRaw.trim().replace(/\s+/g, " ");
      if (!display || display.length < 2) return;
      const folded = normalizePersianSearchQuery(display);
      if (!folded) return;
      const compact = compactPersianSearchKey(display);
      const existing = byFolded.get(folded);
      if (existing) {
        existing.frequency += frequency;
        return;
      }
      const entry: VocabEntry = { display, folded, compact, frequency };
      byFolded.set(folded, entry);
      if (compact && !byCompact.has(compact)) {
        byCompact.set(compact, entry);
      }
    };

    try {
      const aliasSettings = await platformSettingsServiceInstance.get(
        "search_query_aliases",
      );
      for (const item of aliasSettings.items) {
        if (!item.active) continue;
        upsert(item.to, 5);
        upsert(item.from, 2);
      }
    } catch {
      // ignore
    }

    try {
      const suggestionSettings = await platformSettingsServiceInstance.get(
        "search_suggestions",
      );
      for (const item of suggestionSettings.items) {
        if (!item.isActive) continue;
        upsert(item.term, 4);
      }
    } catch {
      // ignore
    }

    try {
      const categoryRows = await this.db.instance
        .select({ name: categories.name })
        .from(categories)
        .limit(SEARCH_CORRECTION_CONFIG.maxCategoryTerms);
      for (const row of categoryRows) upsert(row.name, 3);
    } catch {
      // ignore
    }

    try {
      const commodityRows = await this.db.instance
        .select({ name: priceCommodities.name })
        .from(priceCommodities)
        .limit(SEARCH_CORRECTION_CONFIG.maxCommodityTerms);
      for (const row of commodityRows) upsert(row.name, 3);
    } catch {
      // ignore
    }

    try {
      const trending = await this.db.instance
        .select({
          term: searchEvents.term,
          count: sql<number>`COUNT(*)`.mapWith(Number),
        })
        .from(searchEvents)
        .groupBy(searchEvents.term)
        .orderBy(desc(sql`COUNT(*)`))
        .limit(SEARCH_CORRECTION_CONFIG.maxTrendingTerms);
      for (const row of trending) upsert(row.term, Math.min(20, row.count));
    } catch {
      // ignore
    }

    const titleLimit = Math.floor(SEARCH_CORRECTION_CONFIG.maxListingTitles / 3);
    try {
      const classified = await this.db.instance
        .selectDistinct({ title: classifiedListings.title })
        .from(classifiedListings)
        .orderBy(desc(classifiedListings.id))
        .limit(titleLimit);
      for (const row of classified) upsert(row.title, 1);
    } catch {
      // ignore
    }

    try {
      const products = await this.db.instance
        .select({ title: ownerProductRegistrations.title })
        .from(ownerProductRegistrations)
        .orderBy(desc(ownerProductRegistrations.id))
        .limit(titleLimit);
      for (const row of products) {
        if (row.title) upsert(row.title, 1);
      }
    } catch {
      // ignore
    }

    try {
      const supplier = await this.db.instance
        .selectDistinct({ title: productSupplierListings.title })
        .from(productSupplierListings)
        .where(isNull(productSupplierListings.deletedAt))
        .orderBy(desc(productSupplierListings.id))
        .limit(titleLimit);
      for (const row of supplier) upsert(row.title, 1);
    } catch {
      // ignore
    }

    for (const entry of [...byFolded.values()]) {
      const tokens = entry.folded.split(/\s+/).filter(Boolean);
      if (tokens.length < 2) continue;
      for (const token of tokens) {
        if (token.length < SEARCH_CORRECTION_CONFIG.minTokenLength) continue;
        if (byFolded.has(token)) continue;
        upsert(token, Math.max(1, Math.floor(entry.frequency / 2)));
      }
    }

    const byLength = new Map<number, string[]>();
    for (const folded of byFolded.keys()) {
      const len = folded.length;
      const bucket = byLength.get(len) ?? [];
      bucket.push(folded);
      byLength.set(len, bucket);
    }

    // Seed defaults always apply; platform-settings rows override same fromFolded keys.
    const seedAliases = createEmptyVocabSnapshot().aliases;
    const aliasByFrom = new Map(
      seedAliases.map((item) => [item.fromFolded, item] as const),
    );
    try {
      const aliasSettings = await platformSettingsServiceInstance.get(
        "search_query_aliases",
      );
      for (const item of aliasSettings.items.filter((row) => row.active)) {
        const fromFolded = normalizePersianSearchQuery(item.from);
        const toFolded = normalizePersianSearchQuery(item.to);
        if (!fromFolded || !toFolded) continue;
        aliasByFrom.set(fromFolded, {
          fromFolded,
          toDisplay: item.to.trim().replace(/\s+/g, " "),
          toFolded,
        });
      }
    } catch {
      // keep seed aliases
    }
    const aliases = [...aliasByFrom.values()];

    setVocabSnapshot({
      byFolded,
      byCompact,
      byLength,
      aliases,
      loadedAt: Date.now(),
    });
  }
}

const vocabularyInstance = new SearchVocabularyService(dbServiceInstance);

setVocabRefresher(() => vocabularyInstance.ensureFresh());

export const searchVocabularyServiceInstance = vocabularyInstance;
