import { describe, expect, test } from "bun:test";

import {
  normalizeCompareNeedle,
  normalizeCompareQuery,
  titleMatchStrength,
} from "@modules/compare/compare.normalize";
import { classifyMarketplaceIntent } from "@modules/compare/compare.insights";

describe("compare.normalize", () => {
  test("maps Arabic yeh/kaf to Persian", () => {
    expect(normalizeCompareQuery("كود")).toBe("کود");
    expect(normalizeCompareNeedle("بذر هيوميك")).toContain("هیومیک");
  });

  test("collapses half-space and punctuation", () => {
    expect(normalizeCompareQuery("بذر\u200cگوجه")).toBe("بذر گوجه");
    expect(normalizeCompareNeedle("سم، آفت‌کش؟")).toContain("سم");
  });

  test("maps Persian/Arabic digits", () => {
    expect(normalizeCompareQuery("سم ۱۲۳")).toBe("سم 123");
    expect(normalizeCompareQuery("سم ١٢٣")).toBe("سم 123");
  });

  test("applies narrow synonyms on needle", () => {
    expect(normalizeCompareNeedle("بذری")).toBe("بذر");
    expect(normalizeCompareNeedle("سموم")).toBe("سم");
    expect(normalizeCompareNeedle("نشاء")).toBe("نشا");
  });

  test("titleMatchStrength exact/contains/none", () => {
    expect(titleMatchStrength("بذر گوجه", "بذر گوجه")).toBe("exact");
    expect(titleMatchStrength("بذر گوجه هیبرید", "بذر گوجه")).toBe("contains");
    expect(titleMatchStrength("کود اوره", "بذر")).toBe("none");
  });

  test("intent uses normalized synonyms", () => {
    expect(classifyMarketplaceIntent("بذری")).toBe("inputs");
    expect(classifyMarketplaceIntent("سموم")).toBe("inputs");
    expect(classifyMarketplaceIntent("كود")).toBe("inputs");
    expect(classifyMarketplaceIntent("آبياري")).toBe("equipment");
    expect(classifyMarketplaceIntent("سیب")).toBe("general");
  });
});
