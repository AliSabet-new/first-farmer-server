import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { classifiedListingServiceInstance } from "@modules/classified-listing";
import { ownerProductServiceInstance } from "@modules/owner-product";
import {
  mapClassifiedToSearchAd,
  mapOwnerProductToSearchProperty,
} from "@modules/search/search.mapper";
import type { SearchAnalyticsResource } from "@modules/search/search-analytics.service";
import { searchAnalyticsServiceInstance } from "@modules/search/search-analytics.service";
import { buildSearchSuggestionsList, normalizeSearchTermKey } from "@modules/search/search-suggestions.utils";
import type { SearchScope } from "@modules/search/search.dto";

const SEARCH_LIMIT = 50;

function analyticsResourcesForScope(scope: SearchScope): SearchAnalyticsResource[] {
  if (scope === "ads") return ["classified"];
  if (scope === "properties") return ["owner_product"];
  return ["classified", "owner_product"];
}

export class SearchService {
  async search(query: string, userId?: number | null, scope: SearchScope = "all") {
    void searchAnalyticsServiceInstance.recordSearch(
      query,
      analyticsResourcesForScope(scope),
      userId,
    );

    const includeAds = scope === "all" || scope === "ads";
    const includeProducts = scope === "all" || scope === "properties";

    const [adsResult, propertiesResult] = await Promise.all([
      includeAds
        ? classifiedListingServiceInstance.listFeed({
            page: 0,
            limit: SEARCH_LIMIT,
            sort: "newest",
            search: query,
          })
        : Promise.resolve({ data: [] as Awaited<ReturnType<typeof classifiedListingServiceInstance.listFeed>>["data"] }),
      includeProducts
        ? ownerProductServiceInstance.listFeed({
            page: 0,
            limit: SEARCH_LIMIT,
            sort: "newest",
            search: query,
          })
        : Promise.resolve({ data: [] as Awaited<ReturnType<typeof ownerProductServiceInstance.listFeed>>["data"] }),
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
