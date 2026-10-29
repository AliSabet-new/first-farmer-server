/**
 * Shared Market Pulse query normalization.
 * Keep original `q` for display/URLs; use normalized form for matching.
 */

const ARABIC_YEH = /\u064A/g; // ي
const PERSIAN_YEH = "\u06CC"; // ی
const ARABIC_KAF = /\u0643/g; // ك
const PERSIAN_KAF = "\u06A9"; // ک
const HALF_SPACE = /[\u200C\u200B\uFEFF]/g;
const MULTI_SPACE = /\s+/g;
const HARMLESS_PUNCT = /[،,.;:!?؟«»""''()[\]{}]/g;
const ARABIC_DIGITS = /[٠-٩]/g;
const PERSIAN_DIGITS = /[۰-۹]/g;

const ARABIC_DIGIT_MAP: Record<string, string> = {
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
};

const PERSIAN_DIGIT_MAP: Record<string, string> = {
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
};

/** Narrow ag synonym → canonical token (applied after character normalize). */
const SYNONYM_MAP: Array<{ from: string; to: string }> = [
  { from: "بذری", to: "بذر" },
  { from: "بذرها", to: "بذر" },
  { from: "سموم", to: "سم" },
  { from: "کودی", to: "کود" },
  { from: "کودها", to: "کود" },
  { from: "نشاء", to: "نشا" },
  { from: "نهادهها", to: "نهاده" },
  { from: "تجهیزاتکشاورزی", to: "تجهیزات" },
  { from: "آبیاریقطرهای", to: "آبیاری" },
  { from: "ابياري", to: "آبیاری" },
];

function mapDigits(value: string) {
  return value
    .replace(ARABIC_DIGITS, (d) => ARABIC_DIGIT_MAP[d] ?? d)
    .replace(PERSIAN_DIGITS, (d) => PERSIAN_DIGIT_MAP[d] ?? d);
}

/**
 * Character + whitespace normalize (no synonym collapse).
 * Safe for includes() checks against titles.
 */
export function normalizeCompareQuery(value: string): string {
  return mapDigits(value)
    .replace(ARABIC_YEH, PERSIAN_YEH)
    .replace(ARABIC_KAF, PERSIAN_KAF)
    .replace(HALF_SPACE, " ")
    .replace(HARMLESS_PUNCT, " ")
    .trim()
    .toLowerCase()
    .replace(MULTI_SPACE, " ");
}

/** Compact form for substring intent / catalog heuristics (no spaces). */
export function normalizeCompareNeedle(value: string): string {
  let needle = normalizeCompareQuery(value).replace(/\s+/g, "");
  for (const { from, to } of SYNONYM_MAP) {
    if (needle.includes(from)) needle = needle.split(from).join(to);
  }
  return needle;
}

/** Apply synonym expansion for keyword lists (canonical forms). */
export function expandCompareSynonyms(needle: string): string {
  let out = needle;
  for (const { from, to } of SYNONYM_MAP) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}

export type TitleMatchStrength = "exact" | "contains" | "none";

export function titleMatchStrength(
  title: string | null | undefined,
  query: string,
): TitleMatchStrength {
  const t = normalizeCompareNeedle(title ?? "");
  const q = normalizeCompareNeedle(query);
  if (!t || !q) return "none";
  if (t === q) return "exact";
  if (t.includes(q) || q.includes(t)) return "contains";
  return "none";
}
