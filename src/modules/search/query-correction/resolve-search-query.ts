import {
  compactPersianSearchKey,
  normalizePersianSearchQuery,
} from "@/common/utils/persian-search.utils";
import { SEARCH_CORRECTION_CONFIG } from "@modules/search/query-correction/search-correction.config";
import type {
  ResolveSearchQueryOptions,
  ResolveSearchQueryResult,
  SearchCorrectionMeta,
  SearchVocabSnapshot,
  VocabEntry,
} from "@modules/search/query-correction/search-correction.types";
import { damerauLevenshtein } from "@modules/search/query-correction/damerau-levenshtein";
import { isForceOriginalSearchActive } from "@modules/search/query-correction/force-original-context";
import {
  ensureVocabFresh,
  getVocabSnapshot,
} from "@modules/search/query-correction/vocab-snapshot.store";

const ORDER_CODE_RE = /^[a-z0-9][\w-]{2,19}$/i;
const PURE_NUMERIC_RE = /^\d+([./]\d+)?$/;

const isSkippableToken = (token: string) => {
  if (token.length < SEARCH_CORRECTION_CONFIG.minTokenLength) return true;
  if (PURE_NUMERIC_RE.test(token)) return true;
  if (ORDER_CODE_RE.test(token) && /[a-z]/i.test(token) && /\d/.test(token)) {
    return true;
  }
  return false;
};

const applyAliases = (
  normalized: string,
  snapshot: SearchVocabSnapshot,
): { text: string; changed: boolean } => {
  let text = normalized;
  let changed = false;

  const phraseAliases = [...snapshot.aliases].sort(
    (a, b) => b.fromFolded.length - a.fromFolded.length,
  );

  for (const alias of phraseAliases) {
    if (!alias.fromFolded) continue;
    if (text === alias.fromFolded) {
      // Same folded form (e.g. نشاء→نشا) is not a rewrite.
      if (text !== alias.toFolded) {
        text = alias.toFolded;
        changed = true;
      }
      continue;
    }
    const parts = text.split(/\s+/);
    let localChange = false;
    const next = parts.map((part) => {
      if (part === alias.fromFolded && part !== alias.toFolded) {
        localChange = true;
        return alias.toFolded;
      }
      return part;
    });
    if (localChange) {
      text = next.join(" ");
      changed = true;
    }
  }

  return { text, changed };
};

type TokenCandidate = {
  entry: VocabEntry;
  distance: number;
  score: number;
};

const scoreCandidate = (token: string, entry: VocabEntry, distance: number) => {
  const len = Math.max(token.length, entry.folded.length);
  const similarity = 1 - distance / Math.max(1, len);
  const freqBoost =
    SEARCH_CORRECTION_CONFIG.frequencyWeight *
    Math.log1p(Math.max(0, entry.frequency));
  return similarity + freqBoost;
};

const findTokenCandidates = (
  token: string,
  snapshot: SearchVocabSnapshot,
): TokenCandidate[] => {
  const maxDistance =
    token.length >= SEARCH_CORRECTION_CONFIG.longTokenMinLength
      ? SEARCH_CORRECTION_CONFIG.maxDistanceLong
      : SEARCH_CORRECTION_CONFIG.maxDistanceShort;

  const candidates: TokenCandidate[] = [];
  const lengths = [token.length - 1, token.length, token.length + 1].filter(
    (len) => len > 0,
  );

  for (const len of lengths) {
    const bucket = snapshot.byLength.get(len) ?? [];
    for (const folded of bucket) {
      const distance = damerauLevenshtein(token, folded);
      if (distance === 0 || distance > maxDistance) continue;
      const entry = snapshot.byFolded.get(folded);
      if (!entry) continue;
      candidates.push({
        entry,
        distance,
        score: scoreCandidate(token, entry, distance),
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.distance - b.distance);
  return candidates.slice(0, SEARCH_CORRECTION_CONFIG.maxCandidatesPerToken);
};

const buildMeta = (
  original: string,
  normalized: string,
  partial: Partial<SearchCorrectionMeta> &
    Pick<SearchCorrectionMeta, "confidence" | "applied">,
): SearchCorrectionMeta => ({
  original,
  normalized,
  applied: partial.applied,
  confidence: partial.confidence,
  corrected: partial.corrected,
  suggestion: partial.suggestion,
});

/**
 * Sync resolve using the in-memory vocab snapshot.
 * Triggers a background refresh when TTL expires.
 */
export function resolveSearchQuery(
  raw: string,
  options: ResolveSearchQueryOptions = {},
): ResolveSearchQueryResult {
  ensureVocabFresh();
  const snapshot = getVocabSnapshot();

  const original = String(raw ?? "");
  const normalized = normalizePersianSearchQuery(original);

  if (!normalized) {
    return {
      original,
      normalized: "",
      effective: "",
      correction: buildMeta(original, "", {
        applied: false,
        confidence: "exact",
      }),
    };
  }

  if (options.forceOriginal || isForceOriginalSearchActive()) {
    return {
      original,
      normalized,
      effective: normalized,
      correction: buildMeta(original, normalized, {
        applied: false,
        confidence: "exact",
      }),
    };
  }

  // Aliases first — vocab refresh upserts alias `from` terms, which would otherwise
  // short-circuit exact match and skip synonym rewrite (e.g. گوچه → گوجه).
  const aliased = applyAliases(normalized, snapshot);
  let working = aliased.text;

  // Exact folded or compact vocab hit → no further fuzzy rewrite.
  const compact = compactPersianSearchKey(working);
  const exact =
    snapshot.byFolded.get(working) ??
    (compact ? snapshot.byCompact.get(compact) : undefined);

  if (exact && !aliased.changed) {
    const display = exact.display;
    const effective =
      compact && compact === exact.compact && working !== exact.folded
        ? exact.folded
        : working;
    // Compact-only hit (کوداوره → کود اوره): treat as high-confidence spacing fix.
    if (compact === exact.compact && working.replace(/\s+/g, "") === compact && working !== exact.folded) {
      return {
        original,
        normalized,
        effective: exact.folded,
        correction: buildMeta(original, normalized, {
          applied: true,
          confidence: "high",
          corrected: display,
          suggestion: display,
        }),
      };
    }
    return {
      original,
      normalized,
      effective,
      correction: buildMeta(original, normalized, {
        applied: false,
        confidence: "exact",
      }),
    };
  }

  if (snapshot.byFolded.has(working) || snapshot.byCompact.has(compactPersianSearchKey(working))) {
    const entry =
      snapshot.byFolded.get(working) ??
      snapshot.byCompact.get(compactPersianSearchKey(working));
    const display = entry?.display ?? working;
    return {
      original,
      normalized,
      effective: working,
      correction: buildMeta(original, normalized, {
        applied: aliased.changed,
        confidence: aliased.changed ? "high" : "exact",
        corrected: aliased.changed ? display : undefined,
        suggestion: aliased.changed ? display : undefined,
      }),
    };
  }

  const tokens = working.split(/\s+/).filter(Boolean);
  const correctedTokens: string[] = [];
  const displayTokens: string[] = [];
  let correctedCount = 0;
  let bestDistance = 0;
  let ambiguous = false;
  let anyCorrection = false;

  for (const token of tokens) {
    if (isSkippableToken(token) || snapshot.byFolded.has(token)) {
      correctedTokens.push(token);
      displayTokens.push(snapshot.byFolded.get(token)?.display ?? token);
      continue;
    }

    if (correctedCount >= SEARCH_CORRECTION_CONFIG.maxCorrectedTokens) {
      correctedTokens.push(token);
      displayTokens.push(token);
      continue;
    }

    const candidates = findTokenCandidates(token, snapshot);
    if (candidates.length === 0) {
      correctedTokens.push(token);
      displayTokens.push(token);
      continue;
    }

    const top = candidates[0]!;
    const closeSeconds = candidates.filter(
      (item) => item.distance === top.distance && item.score >= top.score * 0.98,
    );
    if (closeSeconds.length > 1) {
      ambiguous = true;
      correctedTokens.push(token);
      displayTokens.push(token);
      continue;
    }

    anyCorrection = true;
    correctedCount += 1;
    bestDistance = Math.max(bestDistance, top.distance);
    correctedTokens.push(top.entry.folded);
    displayTokens.push(top.entry.display);
  }

  const correctedFolded = correctedTokens.join(" ");
  const correctedDisplay = displayTokens.join(" ");

  if (!anyCorrection && !aliased.changed) {
    return {
      original,
      normalized,
      effective: normalized,
      correction: buildMeta(original, normalized, {
        applied: false,
        confidence: ambiguous ? "ambiguous" : "low",
        suggestion: ambiguous ? undefined : undefined,
      }),
    };
  }

  if (ambiguous && anyCorrection === false) {
    return {
      original,
      normalized,
      effective: working,
      correction: buildMeta(original, normalized, {
        applied: false,
        confidence: "ambiguous",
      }),
    };
  }

  const uniqueWinner = !ambiguous;
  const longEnough = tokens.every(
    (token) =>
      isSkippableToken(token) ||
      token.length >= SEARCH_CORRECTION_CONFIG.highMinTokenLength ||
      snapshot.byFolded.has(token),
  );

  if (
    uniqueWinner &&
    (aliased.changed || anyCorrection) &&
    bestDistance <= SEARCH_CORRECTION_CONFIG.highMaxDistance &&
    (longEnough || aliased.changed)
  ) {
    return {
      original,
      normalized,
      effective: correctedFolded,
      correction: buildMeta(original, normalized, {
        applied: true,
        confidence: "high",
        corrected: correctedDisplay,
        suggestion: correctedDisplay,
      }),
    };
  }

  if (
    (aliased.changed || anyCorrection) &&
    bestDistance <= SEARCH_CORRECTION_CONFIG.mediumMaxDistance
  ) {
    return {
      original,
      normalized,
      effective: working,
      correction: buildMeta(original, normalized, {
        applied: false,
        confidence: ambiguous ? "ambiguous" : "medium",
        suggestion: correctedDisplay,
      }),
    };
  }

  return {
    original,
    normalized,
    effective: working,
    correction: buildMeta(original, normalized, {
      applied: false,
      confidence: ambiguous ? "ambiguous" : "low",
    }),
  };
}
