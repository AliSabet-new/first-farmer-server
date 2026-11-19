import {
  compactPersianSearchKey,
  normalizePersianSearchQuery,
} from "@/common/utils/persian-search.utils";
import { DEFAULT_SEARCH_QUERY_ALIASES } from "@modules/platform-settings/platform-settings.registry";
import type {
  SearchVocabSnapshot,
  VocabEntry,
} from "@modules/search/query-correction/search-correction.types";

const seedAliases = () =>
  DEFAULT_SEARCH_QUERY_ALIASES.filter((item) => item.active).map((item) => ({
    fromFolded: normalizePersianSearchQuery(item.from),
    toDisplay: item.to.trim().replace(/\s+/g, " "),
    toFolded: normalizePersianSearchQuery(item.to),
  }));

export const createEmptyVocabSnapshot = (): SearchVocabSnapshot => ({
  byFolded: new Map(),
  byCompact: new Map(),
  byLength: new Map(),
  aliases: seedAliases(),
  loadedAt: 0,
});

let snapshot: SearchVocabSnapshot = createEmptyVocabSnapshot();
let refresher: (() => void) | null = null;

export function getVocabSnapshot(): SearchVocabSnapshot {
  return snapshot;
}

export function setVocabSnapshot(next: SearchVocabSnapshot) {
  snapshot = next;
}

export function setVocabRefresher(fn: (() => void) | null) {
  refresher = fn;
}

export function ensureVocabFresh() {
  refresher?.();
}

/** Test/helper: upsert display terms into the live snapshot. */
export function upsertVocabTerms(
  terms: Array<{ display: string; frequency?: number }>,
) {
  for (const term of terms) {
    const display = term.display.trim().replace(/\s+/g, " ");
    if (!display) continue;
    const folded = normalizePersianSearchQuery(display);
    const compact = compactPersianSearchKey(display);
    if (!folded) continue;
    const existing = snapshot.byFolded.get(folded);
    if (existing) {
      existing.frequency += term.frequency ?? 1;
      continue;
    }
    const entry: VocabEntry = {
      display,
      folded,
      compact,
      frequency: term.frequency ?? 1,
    };
    snapshot.byFolded.set(folded, entry);
    if (compact && !snapshot.byCompact.has(compact)) {
      snapshot.byCompact.set(compact, entry);
    }
    const bucket = snapshot.byLength.get(folded.length) ?? [];
    if (!bucket.includes(folded)) bucket.push(folded);
    snapshot.byLength.set(folded.length, bucket);
  }
  snapshot.loadedAt = Date.now();
}
