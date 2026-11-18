import { or, sql, type SQL, type SQLWrapper } from "drizzle-orm";

import { toLatinDigits } from "@/common/utils/phone";

/**
 * Persian/Arabic letter folds for search matching (not for display).
 * Same map is applied in JS and in MySQL REPLACE chains so query and stored text agree.
 *
 * Notable: آ أ إ ٱ → ا  |  ی ى ے ئ → ي  |  ک ڪ → ك  |  ةہۀۃ → ه
 *
 * Packages that do similar JS-side work: `arabic-normalize`, `persian-normalize` (foldForSearch),
 * `parsi-text` (display normalize only — does not fold آ→ا). We keep a local fold so SQL
 * REPLACE stays in lockstep without an extra dependency.
 */
export const PERSIAN_SEARCH_LETTER_FOLDS: ReadonlyArray<readonly [from: string, to: string]> = [
  ["آ", "ا"],
  ["أ", "ا"],
  ["إ", "ا"],
  ["ٱ", "ا"],
  ["ء", ""],
  ["ی", "ي"],
  ["ى", "ي"],
  ["ے", "ي"],
  ["ئ", "ي"],
  ["ک", "ك"],
  ["ڪ", "ك"],
  ["ة", "ه"],
  ["ہ", "ه"],
  ["ۀ", "ه"],
  ["ۃ", "ه"],
  ["ؤ", "و"],
  ["ـ", ""],
] as const;

/** Harakat + Quranic marks commonly pasted into titles/bodies. */
const HARAKAT_AND_MARKS_RE =
  /[\u064B-\u065F\u0670\u06D6-\u06ED\u08E4-\u08FF\uFE70-\uFE7F]/g;

const ZWNJ_RE = /\u200c+/g;

export function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export function escapeMysqlRegexp(value: string) {
  return value.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}

/** Fold text for comparison / LIKE / REGEXP needles. */
export function foldPersianForSearch(input: string): string {
  let value = String(input ?? "").normalize("NFC");
  value = value.replace(HARAKAT_AND_MARKS_RE, "");
  value = value.replace(ZWNJ_RE, "");
  for (const [from, to] of PERSIAN_SEARCH_LETTER_FOLDS) {
    if (from) value = value.split(from).join(to);
  }
  value = toLatinDigits(value);
  value = value.toLocaleLowerCase("fa-IR");
  return value.trim().replace(/\s+/g, " ");
}

/** MySQL expression that applies the same letter folds to a column (or nested SQL). */
export function sqlFoldPersianColumn(column: SQLWrapper): SQL {
  let expression: SQL = sql`${column}`;
  for (const [from, to] of PERSIAN_SEARCH_LETTER_FOLDS) {
    expression = sql`REPLACE(${expression}, ${from}, ${to})`;
  }
  // Digits: Persian then Arabic-Indic → Latin (mirrors toLatinDigits).
  const digitPairs: Array<[string, string]> = [
    ["۰", "0"],
    ["۱", "1"],
    ["۲", "2"],
    ["۳", "3"],
    ["۴", "4"],
    ["۵", "5"],
    ["۶", "6"],
    ["۷", "7"],
    ["۸", "8"],
    ["۹", "9"],
    ["٠", "0"],
    ["١", "1"],
    ["٢", "2"],
    ["٣", "3"],
    ["٤", "4"],
    ["٥", "5"],
    ["٦", "6"],
    ["٧", "7"],
    ["٨", "8"],
    ["٩", "9"],
  ];
  for (const [from, to] of digitPairs) {
    expression = sql`REPLACE(${expression}, ${from}, ${to})`;
  }
  return expression;
}

/** `%...%` pattern after fold + LIKE escape (for raw SQL fragments). */
export function persianFoldedLikePattern(rawSearch: string): string {
  const term = foldPersianForSearch(rawSearch);
  return `%${escapeLikePattern(term)}%`;
}

/** Case/fold-insensitive substring match. */
export function persianLike(column: SQLWrapper, rawSearch: string): SQL {
  const pattern = persianFoldedLikePattern(rawSearch);
  return sql`${sqlFoldPersianColumn(column)} LIKE ${pattern}`;
}

/** OR of persianLike across columns; undefined when search empty. */
export function persianContainsWhere(
  columns: SQLWrapper[],
  search: string | undefined | null,
): SQL | undefined {
  const raw = search?.trim();
  if (!raw || columns.length === 0) return undefined;
  const term = foldPersianForSearch(raw);
  if (!term) return undefined;
  return or(...columns.map((column) => persianLike(column, raw)));
}

/**
 * Whole-word match on a folded column (same word-boundary idea as listingWordSearchWhere).
 * Letters/digits stay inside the word; spaces, punctuation, and ZWNJ split words.
 */
export function persianWordSearchWhere(column: SQLWrapper, search?: string): SQL | undefined {
  const term = foldPersianForSearch(search ?? "");
  if (!term) return undefined;
  const escaped = escapeMysqlRegexp(term);
  const boundary = "[^\\p{L}\\p{N}_]";
  const pattern = `(^|${boundary})${escaped}(${boundary}|$)`;
  return sql`${sqlFoldPersianColumn(column)} REGEXP ${pattern}`;
}
