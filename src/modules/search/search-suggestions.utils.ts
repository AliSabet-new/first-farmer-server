import { foldPersianForSearch } from "@/common/utils/persian-search.utils";
import type { SearchSuggestionsSettings } from "@modules/platform-settings/platform-settings.registry";

export function normalizeSearchTerm(term: string) {
  return term.trim().replace(/\s+/g, " ");
}

export function normalizeSearchTermKey(term: string) {
  return foldPersianForSearch(normalizeSearchTerm(term));
}

export function buildSearchSuggestionsList(
  settings: SearchSuggestionsSettings,
  trendingTerms: string[],
): string[] {
  const blocked = new Set(settings.blockedTerms.map(normalizeSearchTermKey));
  const seen = new Set<string>();
  const results: string[] = [];

  const pushTerm = (term: string) => {
    const normalized = normalizeSearchTerm(term);
    if (!normalized) return;

    const key = normalizeSearchTermKey(normalized);
    if (blocked.has(key) || seen.has(key)) return;

    seen.add(key);
    results.push(normalized);
  };

  for (const item of settings.items) {
    if (!item.isActive) continue;
    pushTerm(item.term);
    if (results.length >= settings.maxDisplay) return results;
  }

  if (settings.includeTrending) {
    for (const term of trendingTerms) {
      pushTerm(term);
      if (results.length >= settings.maxDisplay) break;
    }
  }

  return results;
}
