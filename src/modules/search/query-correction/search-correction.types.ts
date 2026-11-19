import type { SearchCorrectionConfidence } from "@modules/search/query-correction/search-correction.config";

export type SearchCorrectionMeta = {
  original: string;
  normalized: string;
  corrected?: string;
  applied: boolean;
  confidence: SearchCorrectionConfidence;
  suggestion?: string;
};

export type ResolveSearchQueryResult = {
  original: string;
  normalized: string;
  /** Query string used for SQL matching (may equal normalized or corrected). */
  effective: string;
  correction: SearchCorrectionMeta;
};

export type ResolveSearchQueryOptions = {
  /** Skip rewrite/suggestion; still normalize. */
  forceOriginal?: boolean;
};

export type VocabEntry = {
  display: string;
  folded: string;
  compact: string;
  frequency: number;
};

export type SearchVocabSnapshot = {
  byFolded: Map<string, VocabEntry>;
  byCompact: Map<string, VocabEntry>;
  /** Length-bucketed folded keys for candidate generation. */
  byLength: Map<number, string[]>;
  aliases: Array<{ fromFolded: string; toDisplay: string; toFolded: string }>;
  loadedAt: number;
};
