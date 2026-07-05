import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { classifiedListingServiceInstance } from "@modules/classified-listing";
import { ownerProductServiceInstance } from "@modules/owner-product";
import {
  mapClassifiedToSearchAd,
  mapOwnerProductToSearchProperty,
} from "@modules/search/search.mapper";
import { searchAnalyticsServiceInstance } from "@modules/search/search-analytics.service";
import { buildSearchSuggestionsList, normalizeSearchTermKey } from "@modules/search/search-suggestions.utils";

const SEARCH_LIMIT = 50;

export class SearchService {
  async search(query: string, userId?: number | null) {
    void searchAnalyticsServiceInstance.recordSearch(query, userId);

    const [adsResult, propertiesResult] = await Promise.all([
      classifiedListingServiceInstance.listFeed({
        page: 0,
        limit: SEARCH_LIMIT,
        sort: "newest",
        search: query,
      }),
      ownerProductServiceInstance.listFeed({
        page: 0,
        limit: SEARCH_LIMIT,
        sort: "newest",
        search: query,
      }),
    ]);

    return {
      ads: adsResult.data.map(mapClassifiedToSearchAd),
      properties: propertiesResult.data.map(mapOwnerProductToSearchProperty),
    };
  }

  async getSuggestions() {
    const settings = await platformSettingsServiceInstance.get("search_suggestions");

    const manualKeys = new Set([
      ...settings.items.filter((item) => item.isActive).map((item) => normalizeSearchTermKey(item.term)),
      ...settings.blockedTerms.map(normalizeSearchTermKey),
    ]);

    const trending = settings.includeTrending
      ? await searchAnalyticsServiceInstance.listTrendingTerms(
          settings.trendingDays,
          settings.maxDisplay,
          manualKeys,
        )
      : [];

    return {
      title: settings.title,
      terms: buildSearchSuggestionsList(
        settings,
        trending.map((row) => row.term),
      ),
    };
  }
}

export const searchServiceInstance = new SearchService();
