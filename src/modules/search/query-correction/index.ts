import { setPersianSearchNeedleResolver } from "@/common/utils/persian-search.utils";
import { resolveSearchQuery } from "@modules/search/query-correction/resolve-search-query";

export { resolveSearchQuery } from "@modules/search/query-correction/resolve-search-query";
export { SEARCH_CORRECTION_CONFIG } from "@modules/search/query-correction/search-correction.config";
export type {
  ResolveSearchQueryResult,
  SearchCorrectionMeta,
} from "@modules/search/query-correction/search-correction.types";
export {
  runWithForceOriginalSearch,
  isForceOriginalSearchActive,
} from "@modules/search/query-correction/force-original-context";

/** Register platform-wide needle rewrite used by persianLike / word search. */
export function registerPersianSearchCorrection() {
  setPersianSearchNeedleResolver((raw) => resolveSearchQuery(raw).effective);
  // Lazy-load vocabulary service (DB) so unit tests can import resolve without MySQL.
  void import("@modules/search/query-correction/search-vocabulary.service").then(
    ({ searchVocabularyServiceInstance }) => {
      searchVocabularyServiceInstance.ensureFresh();
    },
  );
}
