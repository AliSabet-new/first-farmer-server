import { describe, expect, test } from "bun:test";

import {
  emptyLaneProbe,
  judgmentLineForLane,
  scoreMarketplaceLanes,
  SCORER_VERSION,
  type MarketplaceLaneProbeMap,
} from "@modules/compare/compare.routing";
import {
  computeFairMarketplaceAvg,
  selectHandoffStripRecommendations,
  type CompareOfferSummary,
  type CompareRecommendation,
} from "@modules/compare/compare.insights";

function probes(partial: Partial<MarketplaceLaneProbeMap>): MarketplaceLaneProbeMap {
  return {
    products: emptyLaneProbe(),
    ads: emptyLaneProbe(),
    inputsSuppliers: emptyLaneProbe(),
    equipmentSuppliers: emptyLaneProbe(),
    productSuppliers: emptyLaneProbe(),
    ...partial,
  };
}

describe("scoreMarketplaceLanes v2", () => {
  test("exports scorer version v2", () => {
    expect(SCORER_VERSION).toBe("v2");
  });

  test("exact priced product beats trust-only supplier volume", () => {
    const result = scoreMarketplaceLanes(
      "بسته بذر خیار",
      probes({
        products: {
          hitCount: 1,
          pricedCount: 1,
          verifiedCount: 0,
          catalogMatchCount: 0,
          exactMatchCount: 1,
          containsMatchCount: 0,
          freshCount: 1,
        },
        inputsSuppliers: {
          hitCount: 5,
          pricedCount: 0,
          verifiedCount: 5,
          catalogMatchCount: 0,
          exactMatchCount: 0,
          containsMatchCount: 0,
          freshCount: 0,
        },
      }),
      "inputs",
    );
    expect(result.destination).toBe("handoff");
    expect(result.primaryLane).toBe("products");
  });

  test("unavailable probes soften confidence and are not empty winners", () => {
    const result = scoreMarketplaceLanes(
      "بذر ذرت",
      probes({
        products: { ...emptyLaneProbe(true) },
        ads: { ...emptyLaneProbe(true) },
        inputsSuppliers: {
          hitCount: 4,
          pricedCount: 0,
          verifiedCount: 2,
          catalogMatchCount: 3,
          exactMatchCount: 0,
          containsMatchCount: 1,
          freshCount: 1,
        },
      }),
      "inputs",
    );
    expect(result.destination).toBe("handoff");
    expect(result.primaryLane).toBe("inputsSuppliers");
    expect(result.hadUnavailableProbes).toBe(true);
    expect(result.confidence).not.toBe("high");
  });

  test("all unavailable → empty", () => {
    const result = scoreMarketplaceLanes(
      "بذر",
      probes({
        products: emptyLaneProbe(true),
        ads: emptyLaneProbe(true),
        inputsSuppliers: emptyLaneProbe(true),
        equipmentSuppliers: emptyLaneProbe(true),
        productSuppliers: emptyLaneProbe(true),
      }),
      "inputs",
    );
    expect(result.destination).toBe("empty");
  });
});

describe("fair avg honesty", () => {
  test("avg unreliable below min sample", () => {
    const offers: CompareOfferSummary[] = [
      {
        id: 1,
        sourceType: "farmer_product",
        title: "a",
        href: "/p/1",
        price: 100_000,
        weight: 10,
        unit: "KG",
        coverImage: null,
        cityId: null,
        cityName: null,
        observedAt: null,
      },
      {
        id: 2,
        sourceType: "farmer_product",
        title: "b",
        href: "/p/2",
        price: 120_000,
        weight: 10,
        unit: "KG",
        coverImage: null,
        cityId: null,
        cityName: null,
        observedAt: null,
      },
    ];
    const avg = computeFairMarketplaceAvg(offers);
    expect(avg.avgReliable).toBe(false);
    expect(avg.avgPrice).toBeNull();
  });

  test("judgment never claims avg when unreliable", () => {
    const line = judgmentLineForLane({
      lane: "products",
      recommendationCount: 2,
      avgReliable: false,
      verifiedSupplierCount: 0,
      sparseHint: null,
    });
    expect(line.includes("میانگین")).toBe(true);
    expect(line.includes("قابل‌اعتماد") || line.includes("قابل‌مقایسه")).toBe(true);
  });
});

describe("strip quality bar", () => {
  test("does not pad and drops unverified + closest without avg", () => {
    const rows: CompareRecommendation[] = [
      {
        id: "1",
        type: "closest_to_avg",
        title: "weak avg",
        reason: "نزدیک به میانگین",
        sourceType: "farmer_product",
        sourceId: "1",
        href: "/p/1",
      },
      {
        id: "2",
        type: "verified_supplier",
        title: "shop",
        reason: "تأمین‌کننده مرتبط",
        sourceType: "supplier_listing",
        sourceId: "2",
        href: "/s/2",
        caveats: ["تأییدنشده"],
      },
      {
        id: "3",
        type: "lowest_listed_offer",
        title: "good",
        reason: "ارزان‌ترین",
        sourceType: "farmer_product",
        sourceId: "3",
        href: "/p/3",
      },
      {
        id: "4",
        type: "lowest_listed_offer",
        title: "good",
        reason: "duplicate title",
        sourceType: "farmer_product",
        sourceId: "4",
        href: "/p/4",
      },
    ];
    const selected = selectHandoffStripRecommendations(rows, { avgReliable: false });
    expect(selected).toHaveLength(1);
    expect(selected[0]!.sourceId).toBe("3");
  });

  test("caps at 3 without inventing extras", () => {
    const rows: CompareRecommendation[] = [1, 2, 3, 4].map((n) => ({
      id: String(n),
      type: "lowest_listed_offer" as const,
      title: `offer-${n}`,
      reason: "ok",
      sourceType: "farmer_product" as const,
      sourceId: String(n),
      href: `/p/${n}`,
    }));
    expect(selectHandoffStripRecommendations(rows, { avgReliable: true })).toHaveLength(3);
  });
});
