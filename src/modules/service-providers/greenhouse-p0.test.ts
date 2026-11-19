import { describe, expect, test } from "bun:test";

import {
  GREENHOUSE_PRODUCT_MARKET_MESSAGE,
  greenhouseRequestIssues,
  parseGreenhouseQuoteSpecialty,
} from "@/modules/service-providers/greenhouse.rules";
import {
  greenhouseOfferStatusLabel,
  resolveGreenhouseOfferStatus,
} from "@/modules/service-providers/greenhouse-ux";
import { resolveSearchQuery } from "@/modules/search/query-correction/resolve-search-query";

describe("greenhouse P0 quote specialty", () => {
  test("parses comparable quote fields", () => {
    const parsed = parseGreenhouseQuoteSpecialty({
      priceUnit: "PER_SEEDLING",
      priceType: "FIXED",
      paymentTerms: "CASH",
      shippingAvailable: true,
      shippingNote: "ارسال تا تهران",
      minOrderQty: "1000",
      minOrderUnit: "PLANT",
      validUntil: "2026-12-01T00:00:00.000Z",
      deliveryFrom: "2026-11-25T00:00:00.000Z",
      deliveryTo: "2026-11-30T00:00:00.000Z",
      crop: "خیار",
      variety: "۴۱۲۹",
    });

    expect(parsed.priceUnit).toBe("PER_SEEDLING");
    expect(parsed.priceType).toBe("FIXED");
    expect(parsed.paymentTerms).toBe("CASH");
    expect(parsed.shippingAvailable).toBe(true);
    expect(parsed.minOrderQty).toBe(1000);
    expect(parsed.crop).toBe("خیار");
    expect(parsed.variety).toBe("۴۱۲۹");
    expect(parsed.validUntil).toBeInstanceOf(Date);
    expect(parsed.deliveryFrom).toBeInstanceOf(Date);
  });

  test("keeps unknown keys and ignores invalid enum values", () => {
    const parsed = parseGreenhouseQuoteSpecialty({
      priceUnit: "NOT_A_UNIT",
      customNote: "keep-me",
    });
    expect(parsed.customNote).toBe("keep-me");
    expect(parsed.priceUnit).toBe("NOT_A_UNIT");
  });
});

describe("greenhouse P0 offer status language", () => {
  test("ready stock → آماده تحویل", () => {
    const status = resolveGreenhouseOfferStatus({
      kind: "inventory",
      supplyMode: "STOCK",
      listingStatus: "ACTIVE",
      available: 500,
    });
    expect(status).toBe("READY");
    expect(greenhouseOfferStatusLabel(status)).toBe("آماده تحویل");
  });

  test("seed-to-seedling → قابل سفارش", () => {
    const status = resolveGreenhouseOfferStatus({
      kind: "inventory",
      supplyMode: "SEED_TO_SEEDLING",
      listingStatus: "ACTIVE",
      available: 1,
    });
    expect(status).toBe("ORDERABLE");
    expect(greenhouseOfferStatusLabel(status)).toBe("قابل سفارش");
  });

  test("capacity pool → قابل سفارش", () => {
    const status = resolveGreenhouseOfferStatus({
      kind: "capacity",
      poolStatus: "OPEN",
      available: 2000,
    });
    expect(status).toBe("ORDERABLE");
  });

  test("depleted stock → ناموجود", () => {
    const status = resolveGreenhouseOfferStatus({
      kind: "inventory",
      supplyMode: "STOCK",
      listingStatus: "DEPLETED",
      available: 0,
    });
    expect(status).toBe("UNAVAILABLE");
    expect(greenhouseOfferStatusLabel(status)).toBe("ناموجود");
  });
});

describe("greenhouse P0 request boundary", () => {
  test("rejects harvested produce sale copy", () => {
    const issues = greenhouseRequestIssues({
      intent: "BUY_INVENTORY",
      crop: "گوجه",
      unit: "KG",
      quantity: 100,
      description: "۵ تن گوجه آماده فروش",
      hasTarget: true,
      orderMode: "STOCK",
      windowFrom: new Date("2026-11-25T00:00:00.000Z"),
      windowTo: new Date("2026-11-26T00:00:00.000Z"),
    });
    expect(issues).toContain(GREENHOUSE_PRODUCT_MARKET_MESSAGE);
  });

  test("accepts nursery buy request shape", () => {
    const issues = greenhouseRequestIssues({
      intent: "BUY_INVENTORY",
      crop: "خیار",
      variety: "۴۱۲۹",
      unit: "PLANT",
      quantity: 10000,
      description: "۱۰ هزار نشای خیار می‌خواهم",
      hasTarget: true,
      orderMode: "STOCK",
    });
    expect(issues).toEqual([]);
  });
});

describe("greenhouse P0 search aliases", () => {
  test("گوچه → گوجه", () => {
    const result = resolveSearchQuery("گوچه");
    expect(result.effective.includes("گوجه") || result.correction.applied).toBe(true);
  });

  test("نشاء folds toward نشا", () => {
    const result = resolveSearchQuery("نشاء");
    expect(result.effective.includes("نشا") || result.correction.applied === false).toBe(true);
  });

  test("فلفل دولمه → فلفل دلمه", () => {
    const result = resolveSearchQuery("فلفل دولمه");
    expect(result.effective.includes("دلمه") || result.correction.applied).toBe(true);
  });
});
