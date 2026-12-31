import { describe, expect, test } from "bun:test";

import {
  calculateMarketPriceChange,
  isSupplyDemandMarketPrice,
} from "./market-price-change.utils";

describe("market price change calculation", () => {
  test("uses the previous week when both snapshots are official", () => {
    const result = calculateMarketPriceChange([
      { effectiveDate: "2026-12-28", minPrice: "160000", maxPrice: "180000" },
      { effectiveDate: "2026-12-21", minPrice: "140000", maxPrice: "150000" },
    ], "maxPrice");

    expect(result.percent).toBe(20);
    expect(result.type).toBe("weekly");
  });

  test("treats a multi-week gap without an intervening snapshot as latest official", () => {
    const result = calculateMarketPriceChange([
      { effectiveDate: "2026-12-22", minPrice: "2000", maxPrice: "4000" },
      { effectiveDate: "2026-08-25", minPrice: "2000", maxPrice: "4000" },
    ], "maxPrice");

    expect(result.percent).toBe(0);
    expect(result.type).toBe("latest-official");
    expect(result.basisDate).toBe("2026-08-25");
    expect(result.weeksDistance).toBe(17);
  });

  test("falls back to the latest official rate across supply-demand weeks", () => {
    const result = calculateMarketPriceChange([
      { effectiveDate: "2026-12-28", minPrice: "0", maxPrice: "250000" },
      { effectiveDate: "2026-12-21", minPrice: "0", maxPrice: "0" },
      { effectiveDate: "2026-12-14", minPrice: "130000", maxPrice: "150000" },
    ], "maxPrice");

    expect(result.percent).toBe(66.67);
    expect(result.type).toBe("latest-official");
    expect(result.basisDate).toBe("2026-12-14");
  });

  test("returns no change for equal latest-official prices", () => {
    const result = calculateMarketPriceChange([
      { effectiveDate: "2026-12-28", minPrice: "0", maxPrice: "150000" },
      { effectiveDate: "2026-12-21", minPrice: "0", maxPrice: "0" },
      { effectiveDate: "2026-12-14", minPrice: "0", maxPrice: "150000" },
    ], "maxPrice");

    expect(result.percent).toBe(0);
    expect(result.type).toBe("latest-official");
  });

  test("returns no percentage without a valid previous price", () => {
    const result = calculateMarketPriceChange([
      { effectiveDate: "2026-12-28", minPrice: "0", maxPrice: "250000" },
      { effectiveDate: "2026-12-21", minPrice: "0", maxPrice: "0" },
    ], "maxPrice");

    expect(result.percent).toBeNull();
    expect(result.type).toBe("missing-baseline");
  });

  test("does not calculate a change when the current week is supply-demand", () => {
    const result = calculateMarketPriceChange([
      { effectiveDate: "2026-12-28", minPrice: "0", maxPrice: "0" },
      { effectiveDate: "2026-12-21", minPrice: "130000", maxPrice: "150000" },
    ], "maxPrice");

    expect(result.percent).toBeNull();
  });

  test("calculates minimum and maximum independently", () => {
    const rows = [
      { effectiveDate: "2026-12-28", minPrice: "140000", maxPrice: "0" },
      { effectiveDate: "2026-12-21", minPrice: "120000", maxPrice: "200000" },
    ];

    expect(calculateMarketPriceChange(rows, "minPrice").percent).toBe(16.67);
    expect(calculateMarketPriceChange(rows, "maxPrice").percent).toBeNull();
  });

  test("finds the latest official rate across several supply-demand weeks", () => {
    const result = calculateMarketPriceChange([
      { effectiveDate: "2026-12-28", minPrice: "0", maxPrice: "250000" },
      { effectiveDate: "2026-12-21", minPrice: "0", maxPrice: "0" },
      { effectiveDate: "2026-12-14", minPrice: "0", maxPrice: "0" },
      { effectiveDate: "2026-12-07", minPrice: "130000", maxPrice: "150000" },
    ], "maxPrice");

    expect(result.percent).toBe(66.67);
    expect(result.type).toBe("latest-official");
    expect(result.basisDate).toBe("2026-12-07");
    expect(result.weeksDistance).toBe(3);
  });

  test("recognizes zero-price snapshots as supply-demand", () => {
    expect(isSupplyDemandMarketPrice({
      effectiveDate: "2026-12-28",
      minPrice: "0",
      maxPrice: "0",
      referencePrice: null,
    })).toBe(true);
  });
});
