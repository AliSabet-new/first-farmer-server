import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { classifiedListingServiceInstance } from "@modules/classified-listing";
import { ownerProductServiceInstance } from "@modules/owner-product";
import {
  mapClassifiedToSearchAd,
  mapOwnerProductToSearchProperty,
  type SearchFeedListingRow,
} from "@modules/search/search.mapper";
import type { SearchAnalyticsResource } from "@modules/search/search-analytics.service";
import { searchAnalyticsServiceInstance } from "@modules/search/search-analytics.service";
import {
  buildSearchSuggestionsList,
  normalizeSearchTermKey,
} from "@modules/search/search-suggestions.utils";
import type { SearchScope } from "@modules/search/search.dto";
import { resolveSearchQuery } from "@modules/search/query-correction";
import { runWithForceOriginalSearchAsync } from "@modules/search/query-correction/force-original-context";

const SEARCH_LIMIT = 50;

/** listFeed element types are wider/opaque; cast to the fields search mapping needs. */
function asSearchFeedRow(row: object): SearchFeedListingRow {
  return row as SearchFeedListingRow;
}

function analyticsResourcesForScope(scope: SearchScope): SearchAnalyticsResource[] {
  if (scope === "ads") return ["classified"];
  if (scope === "properties") return ["owner_product"];
  return ["classified", "owner_product"];
}

export class SearchService {
  async search(
    query: string,
    userId?: number | null,
    scope: SearchScope = "all",
    forceOriginal = false,
  ) {
    const resolved = resolveSearchQuery(query, { forceOriginal });

    void searchAnalyticsServiceInstance.recordSearch(
      query,
      analyticsResourcesForScope(scope),
      userId,
    );

    const includeAds = scope === "all" || scope === "ads";
    const includeProducts = scope === "all" || scope === "properties";
    const searchNeedle = forceOriginal ? resolved.normalized : resolved.effective;

    const runFeeds = async () => {
      const [adsResult, propertiesResult] = await Promise.all([
        includeAds
          ? classifiedListingServiceInstance.listFeed({
              page: 0,
              limit: SEARCH_LIMIT,
              sort: "newest",
              search: searchNeedle,
            })
          : Promise.resolve({
              data: [] as Awaited<
                ReturnType<typeof classifiedListingServiceInstance.listFeed>
              >["data"],
            }),
        includeProducts
          ? ownerProductServiceInstance.listFeed({
              page: 0,
              limit: SEARCH_LIMIT,
              sort: "newest",
              search: searchNeedle,
              hasLocation: undefined,
            })
          : Promise.resolve({
              data: [] as Awaited<
                ReturnType<typeof ownerProductServiceInstance.listFeed>
              >["data"],
            }),
      ]);

      return { adsResult, propertiesResult };
    };

    const { adsResult, propertiesResult } = forceOriginal
      ? await runWithForceOriginalSearchAsync(runFeeds)
      : await runFeeds();

    return {
      ads: adsResult.data.map((row) =>
        mapClassifiedToSearchAd(asSearchFeedRow(row)),
      ),
      properties: propertiesResult.data.map((row) =>
        mapOwnerProductToSearchProperty(asSearchFeedRow(row)),
      ),
      correction: resolved.correction,
    };
  }

  async getSuggestions() {
    const settings = await platformSettingsServiceInstance.get("search_suggestions");

    const manualKeys = new Set([
      ...settings.items
        .filter((item) => item.isActive)
        .map((item) => normalizeSearchTermKey(item.term)),
      ...settings.blockedTerms.map(normalizeSearchTermKey),
    ]);

    const trending = settings.includeTrending
      ? await searchAnalyticsServiceInstance.listTrendingTerms(
          settings.trendingDays,
          settings.maxDisplay,
          manualKeys,
        )
      : [];

    const daysFa = String(settings.trendingDays).replace(
      /[0-9]/g,
      (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]!,
    );
    const rawTitle = settings.title.trim();
    const title =
      !rawTitle || rawTitle === "جستجوهای پرطرفدار"
        ? `جستجوهای پرطرفدار ${daysFa} روز اخیر`
        : rawTitle.replace(/[0-9]/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]!);

    return {
      title,
      terms: buildSearchSuggestionsList(
        settings,
        trending.map((row) => row.term),
      ),
    };
  }
}

export const searchServiceInstance = new SearchService();
