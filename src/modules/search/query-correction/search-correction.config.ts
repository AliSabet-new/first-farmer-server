/**
 * Tunable confidence knobs for Persian query correction.
 * Kept in one place — do not scatter magic numbers in scorers.
 *
 * Rationale:
 * - minTokenLength 3: 1–2 char Persian tokens are too ambiguous for DL.
 * - maxDistance 1 for mid tokens / 2 for long: common typos without over-matching.
 * - high needs a unique winner; ambiguityCount > 1 drops to medium/ambiguous.
 * - frequencyWeight soft-boosts catalog/trending terms without overriding distance.
 */
export const SEARCH_CORRECTION_CONFIG = {
  /** Skip typo correction below this folded token length. */
  minTokenLength: 3,
  /** Tokens shorter than this never get distance-2 candidates. */
  longTokenMinLength: 6,
  maxDistanceShort: 1,
  maxDistanceLong: 2,
  maxCandidatesPerToken: 5,
  /** Cap total corrected tokens considered for a multi-word query. */
  maxCorrectedTokens: 3,
  /** Soft score weight for vocab frequency (0–1 scale after log1p). */
  frequencyWeight: 0.15,
  /** High confidence: single candidate, distance ≤ this, length ≥ this. */
  highMaxDistance: 1,
  highMinTokenLength: 4,
  /** Medium: allow suggestion without silent rewrite. */
  mediumMaxDistance: 2,
  vocabTtlMs: 10 * 60_000,
  /** Cap harvested listing titles per refresh. */
  maxListingTitles: 800,
  maxCategoryTerms: 400,
  maxCommodityTerms: 400,
  maxTrendingTerms: 200,
} as const;

export type SearchCorrectionConfidence =
  | "exact"
  | "high"
  | "medium"
  | "low"
  | "ambiguous";
