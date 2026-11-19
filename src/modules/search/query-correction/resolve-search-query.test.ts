import { beforeAll, describe, expect, test } from "bun:test";

import {
  compactPersianSearchKey,
  foldPersianForSearch,
  normalizePersianSearchQuery,
  setPersianSearchNeedleResolver,
} from "@/common/utils/persian-search.utils";
import { damerauLevenshtein } from "@modules/search/query-correction/damerau-levenshtein";
import { resolveSearchQuery } from "@modules/search/query-correction/resolve-search-query";
import { upsertVocabTerms } from "@modules/search/query-correction/vocab-snapshot.store";

beforeAll(() => {
  setPersianSearchNeedleResolver((raw) => resolveSearchQuery(raw).effective);
  upsertVocabTerms([
    { display: "کود اوره", frequency: 20 },
    { display: "تراکتور", frequency: 15 },
    { display: "گوجه", frequency: 12 },
    { display: "نشا", frequency: 12 },
    { display: "فلفل دلمه", frequency: 8 },
    { display: "بادمجان", frequency: 8 },
  ]);
});

describe("persian normalize", () => {
  test("folds yeh and kaf variants", () => {
    expect(foldPersianForSearch("يك")).toBe(foldPersianForSearch("یک"));
    expect(normalizePersianSearchQuery("كود")).toBe(
      normalizePersianSearchQuery("کود"),
    );
  });

  test("ZWNJ variants share a compact key", () => {
    expect(compactPersianSearchKey("گلخانه‌ای")).toBe(
      compactPersianSearchKey("گلخانه ای"),
    );
  });

  test("folds digits", () => {
    expect(normalizePersianSearchQuery("۱۲۳")).toBe("123");
  });

  test("compact key joins spaces", () => {
    expect(compactPersianSearchKey("کود اوره")).toBe(
      compactPersianSearchKey("کوداوره"),
    );
  });
});

describe("damerauLevenshtein", () => {
  test("handles insert delete substitute transpose", () => {
    expect(damerauLevenshtein("تراکتور", "تراکتور")).toBe(0);
    expect(damerauLevenshtein("تراکتور", "تراکتو")).toBe(1);
    expect(damerauLevenshtein("abc", "acb")).toBe(1);
  });
});

describe("resolveSearchQuery", () => {
  test("exact match needs no correction", () => {
    const result = resolveSearchQuery("کود اوره");
    expect(result.correction.confidence).toBe("exact");
    expect(result.correction.applied).toBe(false);
  });

  test("alias گوجه / گوچه", () => {
    const result = resolveSearchQuery("گوچه");
    expect(result.effective).toBe(normalizePersianSearchQuery("گوجه"));
    expect(result.correction.applied).toBe(true);
    expect(result.correction.confidence).toBe("high");
  });

  test("alias still wins when vocab contains the from-term", () => {
    // Vocab refresh upserts alias `from` into byFolded; rewrite must still apply.
    upsertVocabTerms([{ display: "گوچه", frequency: 2 }]);
    upsertVocabTerms([{ display: "گوجه", frequency: 5 }]);
    const result = resolveSearchQuery("گوچه");
    expect(result.effective).toBe(normalizePersianSearchQuery("گوجه"));
    expect(result.correction.applied).toBe(true);
  });

  test("hamza fold makes نشاء match نشا without rewrite", () => {
    const result = resolveSearchQuery("نشاء");
    expect(result.effective).toBe(normalizePersianSearchQuery("نشا"));
    expect(result.correction.confidence).toBe("exact");
  });

  test("compound spacing کوداوره", () => {
    const result = resolveSearchQuery("کوداوره");
    expect(result.correction.applied).toBe(true);
    expect(result.effective).toBe(normalizePersianSearchQuery("کود اوره"));
  });

  test("single-char typo on long token", () => {
    const result = resolveSearchQuery("تراکتو");
    expect(
      result.correction.applied || Boolean(result.correction.suggestion),
    ).toBe(true);
    expect(
      normalizePersianSearchQuery(
        result.correction.corrected ?? result.correction.suggestion ?? "",
      ),
    ).toBe(normalizePersianSearchQuery("تراکتور"));
  });

  test("skips short and numeric queries", () => {
    expect(resolveSearchQuery("۱۲").correction.applied).toBe(false);
    expect(resolveSearchQuery("42").correction.applied).toBe(false);
    expect(resolveSearchQuery("ab").correction.applied).toBe(false);
  });

  test("forceOriginal disables rewrite", () => {
    const result = resolveSearchQuery("گوچه", { forceOriginal: true });
    expect(result.correction.applied).toBe(false);
    expect(result.effective).toBe(normalizePersianSearchQuery("گوچه"));
  });
});
