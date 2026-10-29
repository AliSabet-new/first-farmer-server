import { normalizeCompareNeedle } from "@modules/compare/compare.normalize";

export type CompareOfferSummary = {
  id: number;
  sourceType: "farmer_product" | "classified_ad" | "supplier_listing";
  title: string;
  href: string;
  price: number | null;
  /** Lot amount (product weight); null when unknown (ads/suppliers). */
  weight: number | null;
  unit: string | null;
  coverImage: string | null;
  cityId: number | null;
  cityName: string | null;
  observedAt: string | null;
  trustLevel?: number | null;
  quoteRequired?: boolean;
  isSpecialSale?: boolean;
  promotionUntil?: string | null;
};

export type FairUnitPriceOffer = CompareOfferSummary & {
  unitPrice: number;
  avgUnitLabel: "KG" | "PACK" | "COUNT";
};

export type CompareHubPrice = {
  hubId: number;
  hubName: string;
  trackedItemId: number;
  /** Snapshot minimum (same semantics as prices page). */
  minPrice: number;
  /** Snapshot maximum (same semantics as prices page). */
  maxPrice: number;
  /** Estimated mean / reference (تخمین میانگین) — same as prices page. */
  referencePrice: number | null;
  /** Display / compare reference — prefer max, then reference, then min. */
  price: number;
  unit: string;
  observedAt: string;
  changePercent: number | null;
  freshness: "current" | "stale";
};

export type CompareRecommendation = {
  id: string;
  type:
    | "lowest_hub_price"
    | "lowest_listed_offer"
    | "closest_to_avg"
    | "verified_supplier"
    | "special_sale";
  title: string;
  reason: string;
  sourceType: "market_hub" | "farmer_product" | "classified_ad" | "supplier_listing" | "promotion";
  sourceId: string;
  href: string;
  price?: number;
  unit?: string;
  cityId?: number;
  observedAt?: string;
  caveats?: string[];
};

export type CompareWarning = {
  id: string;
  code: "high_deviation" | "quote_required" | "unverified_supplier" | "stale_snapshot" | "missing_unit";
  message: string;
};

const STALE_DAYS = 3;
const DEVIATION_WARN_PERCENT = 15;

function daysSince(isoDate: string) {
  const t = Date.parse(`${isoDate.slice(0, 10)}T00:00:00.000Z`);
  if (!Number.isFinite(t)) return Number.POSITIVE_INFINITY;
  return Math.floor((Date.now() - t) / (24 * 60 * 60 * 1000));
}

export function isPricedOffer(offer: CompareOfferSummary): boolean {
  return offer.price != null && offer.price > 0 && !offer.quoteRequired;
}

export function isInBandOffer(
  offer: CompareOfferSummary,
  hubMin: number | null,
  hubMax: number | null,
): boolean {
  if (!isPricedOffer(offer) || offer.price == null) return false;
  if (hubMin == null || hubMax == null) return true;
  return offer.price >= hubMin && offer.price <= hubMax;
}

export function meanPositive(values: number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length === 0) return null;
  return Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);
}

export function computeHubAvgPrice(hubPrices: CompareHubPrice[]): number | null {
  const refs = hubPrices
    .map((h) => h.referencePrice)
    .filter((p): p is number => p != null && p > 0);
  if (refs.length > 0) return meanPositive(refs);
  const midpoints = hubPrices
    .filter((h) => h.minPrice > 0 && h.maxPrice > 0)
    .map((h) => (h.minPrice + h.maxPrice) / 2);
  return meanPositive(midpoints);
}

export function buildCompareInsights(input: {
  commodityName: string;
  unit: string | null;
  hubPrices: CompareHubPrice[];
  /** In-band priced offers (+ suppliers for verified pick). */
  offers: CompareOfferSummary[];
  specialSales: CompareOfferSummary[];
  avgTarget?: number | null;
  hubMin?: number | null;
  hubMax?: number | null;
}) {
  const recommendations: CompareRecommendation[] = [];
  const warnings: CompareWarning[] = [];

  const validHubs = input.hubPrices.filter(
    (h) => Number.isFinite(h.minPrice) && h.minPrice > 0 && Number.isFinite(h.maxPrice) && h.maxPrice > 0,
  );
  if (validHubs.length > 0) {
    const lowest = [...validHubs].sort((a, b) => a.minPrice - b.minPrice)[0]!;
    recommendations.push({
      id: `hub-low-${lowest.trackedItemId}`,
      type: "lowest_hub_price",
      title: lowest.hubName,
      reason: `کمترین قیمت ثبت‌شده بین ${validHubs.length.toLocaleString("fa-IR")} میدان دارای دادهٔ معتبر`,
      sourceType: "market_hub",
      sourceId: String(lowest.trackedItemId),
      href: `/compare/${lowest.trackedItemId}`,
      price: lowest.minPrice,
      unit: lowest.unit,
      observedAt: lowest.observedAt,
    });

    if (validHubs.some((h) => h.freshness === "stale" || daysSince(h.observedAt) > STALE_DAYS)) {
      warnings.push({
        id: "stale-hub",
        code: "stale_snapshot",
        message: "برخی قیمت‌های میدان اخیراً به‌روزرسانی نشده‌اند.",
      });
    }
  }

  const pricedOffers = input.offers.filter(isPricedOffer);
  if (pricedOffers.length > 0) {
    const lowestOffer = [...pricedOffers].sort((a, b) => (a.price ?? 0) - (b.price ?? 0))[0]!;
    recommendations.push({
      id: `offer-low-${lowestOffer.sourceType}-${lowestOffer.id}`,
      type: "lowest_listed_offer",
      title: lowestOffer.title,
      reason: `کمترین قیمت هم‌تراز میدان بین ${pricedOffers.length.toLocaleString("fa-IR")} عرضه`,
      sourceType: lowestOffer.sourceType,
      sourceId: String(lowestOffer.id),
      href: lowestOffer.href,
      price: lowestOffer.price ?? undefined,
      unit: lowestOffer.unit ?? undefined,
      cityId: lowestOffer.cityId ?? undefined,
      observedAt: lowestOffer.observedAt ?? undefined,
    });

    const avgTarget =
      input.avgTarget ??
      computeHubAvgPrice(validHubs) ??
      (validHubs[0]?.referencePrice ?? null);
    if (avgTarget != null && avgTarget > 0) {
      const closest = [...pricedOffers].sort(
        (a, b) => Math.abs((a.price ?? 0) - avgTarget) - Math.abs((b.price ?? 0) - avgTarget),
      )[0]!;
      const sameAsLowest =
        closest.id === lowestOffer.id && closest.sourceType === lowestOffer.sourceType;
      if (sameAsLowest) {
        const low = recommendations.find((r) => r.id === `offer-low-${lowestOffer.sourceType}-${lowestOffer.id}`);
        if (low) low.reason = "هم ارزان‌ترین و هم نزدیک به میانگین میدان";
      } else {
        recommendations.push({
          id: `offer-avg-${closest.sourceType}-${closest.id}`,
          type: "closest_to_avg",
          title: closest.title,
          reason: "نزدیک‌ترین قیمت به میانگین میدان",
          sourceType: closest.sourceType,
          sourceId: String(closest.id),
          href: closest.href,
          price: closest.price ?? undefined,
          unit: closest.unit ?? undefined,
          cityId: closest.cityId ?? undefined,
          observedAt: closest.observedAt ?? undefined,
        });
      }
    }

    const hubMin = input.hubMin ?? (validHubs.length ? Math.min(...validHubs.map((h) => h.minPrice)) : null);
    if (hubMin != null && lowestOffer.price != null && hubMin > 0) {
      const deviation = ((lowestOffer.price - hubMin) / hubMin) * 100;
      if (Math.abs(deviation) >= DEVIATION_WARN_PERCENT) {
        warnings.push({
          id: "deviation",
          code: "high_deviation",
          message:
            deviation > 0
              ? `اختلاف قیمت عرضه با میدان بالاست؛ شرایط و کیفیت را بررسی کن.`
              : `قیمت عرضه کمتر از مرجع میدان است؛ صحت آگهی را بررسی کن.`,
        });
      }
    }
  }

  const verified = input.offers.find(
    (o) => o.sourceType === "supplier_listing" && (o.trustLevel ?? 0) >= 2,
  );
  if (verified) {
    recommendations.push({
      id: `verified-${verified.id}`,
      type: "verified_supplier",
      title: verified.title,
      reason:
        verified.price != null
          ? "تأمین‌کننده تأییدشده با قیمت اعلام‌شده"
          : "تأمین‌کننده تأییدشده؛ قیمت نهایی نیازمند استعلام است",
      sourceType: "supplier_listing",
      sourceId: String(verified.id),
      href: verified.href,
      price: verified.price ?? undefined,
      unit: verified.unit ?? undefined,
      cityId: verified.cityId ?? undefined,
      caveats: verified.price == null ? ["نیازمند استعلام"] : undefined,
    });
  } else if (input.offers.some((o) => o.sourceType === "supplier_listing")) {
    warnings.push({
      id: "unverified",
      code: "unverified_supplier",
      message: "وضعیت تأیید این تأمین‌کننده‌ها کامل نیست.",
    });
  }

  if (input.offers.some((o) => o.sourceType === "supplier_listing" && (o.quoteRequired || o.price == null))) {
    warnings.push({
      id: "quote",
      code: "quote_required",
      message: "برخی عرضه‌ها بدون قیمت عمومی‌اند و نیازمند استعلام هستند.",
    });
  }

  const bandMin = input.hubMin ?? null;
  const bandMax = input.hubMax ?? null;
  const special = input.specialSales.find((s) =>
    bandMin != null && bandMax != null ? isInBandOffer(s, bandMin, bandMax) : isPricedOffer(s) || s.isSpecialSale,
  );
  if (special) {
    const alreadyPicked = recommendations.some(
      (r) =>
        (r.sourceType === "farmer_product" || r.sourceType === "promotion") &&
        r.sourceId === String(special.id),
    );
    if (!alreadyPicked) {
      recommendations.push({
        id: `special-${special.id}`,
        type: "special_sale",
        title: special.title,
        reason: special.promotionUntil
          ? `فروش ویژه فعال تا ${special.promotionUntil}`
          : "فروش ویژه فعال",
        sourceType: "promotion",
        sourceId: String(special.id),
        href: special.href,
        price: special.price ?? undefined,
        unit: special.unit ?? undefined,
      });
    }
  }

  return { recommendations: dedupeRecommendations(recommendations), warnings };
}

function dedupeRecommendations(rows: CompareRecommendation[]): CompareRecommendation[] {
  const seen = new Set<string>();
  const out: CompareRecommendation[] = [];
  for (const row of rows) {
    const key = `${row.sourceType}:${row.sourceId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

export const MIN_PRICED_FOR_AVG = 3;

function normalizeUnitKey(unit: string | null | undefined): string | null {
  if (unit == null) return null;
  const key = String(unit).trim().toUpperCase();
  return key.length > 0 ? key : null;
}

/** Convert amount+unit to kilograms when unit is mass-based. */
export function toMassKg(weight: number, unit: string | null | undefined): number | null {
  if (!(Number.isFinite(weight) && weight > 0)) return null;
  const key = normalizeUnitKey(unit);
  if (key === "KG") return weight;
  if (key === "TON") return weight * 1000;
  if (key === "GRAM") return weight / 1000;
  return null;
}

function medianPositive(values: number[]): number | null {
  const sorted = values.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function dropUnitPriceOutliers(
  rows: FairUnitPriceOffer[],
): FairUnitPriceOffer[] {
  if (rows.length < 3) return rows;
  const med = medianPositive(rows.map((r) => r.unitPrice));
  if (med == null || med <= 0) return rows;
  const low = med / 3;
  const high = med * 3;
  const kept = rows.filter((r) => r.unitPrice >= low && r.unitPrice <= high);
  return kept.length > 0 ? kept : rows;
}

/**
 * Build comparable unit prices for marketplace avg.
 * Prefer mass (per KG); else same discrete unit (PACK or COUNT).
 * Ads and missing weight/unit are excluded.
 */
export function filterFairUnitPrices(offers: CompareOfferSummary[]): FairUnitPriceOffer[] {
  const pricedProducts = offers.filter(
    (o) => o.sourceType === "farmer_product" && isPricedOffer(o) && o.price != null,
  );

  const massRows: FairUnitPriceOffer[] = [];
  for (const offer of pricedProducts) {
    const kg = toMassKg(offer.weight ?? 0, offer.unit);
    if (kg == null || kg <= 0 || offer.price == null) continue;
    const unitPrice = offer.price / kg;
    if (!(Number.isFinite(unitPrice) && unitPrice > 0)) continue;
    massRows.push({ ...offer, unitPrice, avgUnitLabel: "KG" });
  }

  if (massRows.length > 0) {
    return dropUnitPriceOutliers(massRows);
  }

  const byUnit = new Map<"PACK" | "COUNT", FairUnitPriceOffer[]>();
  for (const offer of pricedProducts) {
    const key = normalizeUnitKey(offer.unit);
    if (key !== "PACK" && key !== "COUNT") continue;
    const amount = offer.weight;
    if (amount == null || !(Number.isFinite(amount) && amount > 0) || offer.price == null) continue;
    const unitPrice = offer.price / amount;
    if (!(Number.isFinite(unitPrice) && unitPrice > 0)) continue;
    const row: FairUnitPriceOffer = { ...offer, unitPrice, avgUnitLabel: key };
    const list = byUnit.get(key) ?? [];
    list.push(row);
    byUnit.set(key, list);
  }

  const pack = byUnit.get("PACK") ?? [];
  const count = byUnit.get("COUNT") ?? [];
  const discrete = pack.length >= count.length ? pack : count;
  if (discrete.length === 0) return [];
  return dropUnitPriceOutliers(discrete);
}

export function computeFairMarketplaceAvg(offers: CompareOfferSummary[]): {
  avgPrice: number | null;
  avgUnitLabel: "KG" | "PACK" | "COUNT" | null;
  fairOffers: FairUnitPriceOffer[];
  avgReliable: boolean;
} {
  const fairOffers = filterFairUnitPrices(offers);
  const avgReliable = fairOffers.length >= MIN_PRICED_FOR_AVG;
  if (!avgReliable) {
    return { avgPrice: null, avgUnitLabel: null, fairOffers, avgReliable: false };
  }
  const avgPrice = meanPositive(fairOffers.map((o) => o.unitPrice));
  const avgUnitLabel = fairOffers[0]?.avgUnitLabel ?? null;
  return { avgPrice, avgUnitLabel, fairOffers, avgReliable: avgPrice != null };
}

export type MarketplaceIntent = "inputs" | "equipment" | "general";

export type MarketplacePrimaryGroup =
  | "inputsSuppliers"
  | "equipmentSuppliers"
  | "products"
  | "ads"
  | "productSuppliers";

const INPUTS_KEYWORDS = [
  "بذر",
  "کود",
  "سم",
  "نهاده",
  "قارچ",
  "علف",
  "آفت",
  "ریشه",
  "نشاء",
  "نشا",
  "هیومیک",
  "فسفر",
  "ازت",
  "پتاسیم",
  "بذری",
  "سموم",
  "کودی",
];

const EQUIPMENT_KEYWORDS = [
  "تجهیزات",
  "آبیاری",
  "قطره",
  "تراکتور",
  "پهپاد",
  "سمپاش",
  "کمباین",
  "پمپ",
  "شیلنگ",
  "لوله",
  "دریپر",
  "فیلتر",
  "موتور",
  "ادوات",
  "ماشین",
];

function normalizeNeedle(value: string) {
  return normalizeCompareNeedle(value);
}

export function classifyMarketplaceIntent(q: string): MarketplaceIntent {
  const needle = normalizeNeedle(q);
  if (!needle) return "general";
  if (INPUTS_KEYWORDS.some((k) => needle.includes(normalizeNeedle(k)))) return "inputs";
  if (EQUIPMENT_KEYWORDS.some((k) => needle.includes(normalizeNeedle(k)))) return "equipment";
  return "general";
}

export function buildMarketplaceInsights(input: {
  query: string;
  products: CompareOfferSummary[];
  ads: CompareOfferSummary[];
  primarySuppliers: CompareOfferSummary[];
  allSuppliers: CompareOfferSummary[];
  specialSales: CompareOfferSummary[];
  avgReliable: boolean;
  avgPrice: number | null;
  /** Fair unit-normalized offers used for avg / lowest / closest. */
  fairOffers?: FairUnitPriceOffer[];
}) {
  const recommendations: CompareRecommendation[] = [];
  const warnings: CompareWarning[] = [];
  const priced = [...input.products, ...input.ads].filter(isPricedOffer);
  const fair =
    input.fairOffers && input.fairOffers.length > 0
      ? input.fairOffers
      : filterFairUnitPrices([...input.products, ...input.ads]);
  const comparePool = fair.length > 0 ? fair : null;
  const qNorm = normalizeNeedle(input.query);

  if (comparePool != null && comparePool.length > 0) {
    const lowest = [...comparePool].sort((a, b) => a.unitPrice - b.unitPrice)[0]!;
    recommendations.push({
      id: `mkt-low-${lowest.sourceType}-${lowest.id}`,
      type: "lowest_listed_offer",
      title: lowest.title,
      reason: input.avgReliable
        ? `کمترین قیمت واحد بین ${comparePool.length.toLocaleString("fa-IR")} عرضهٔ قابل‌مقایسه`
        : comparePool.length === 1
          ? "تنها عرضهٔ مرتبط با قیمت اعلام‌شده"
          : `ارزان‌ترین واحد بین ${comparePool.length.toLocaleString("fa-IR")} عرضهٔ قابل‌مقایسه (بدون میانگین قابل‌اعتماد)`,
      sourceType: lowest.sourceType,
      sourceId: String(lowest.id),
      href: lowest.href,
      price: lowest.price ?? undefined,
      unit: lowest.unit ?? undefined,
      cityId: lowest.cityId ?? undefined,
    });

    // Closest-to-avg only when fair avg is reliable — never invent a benchmark claim.
    if (input.avgReliable && input.avgPrice != null && input.avgPrice > 0) {
      const closest = [...comparePool].sort(
        (a, b) =>
          Math.abs(a.unitPrice - input.avgPrice!) - Math.abs(b.unitPrice - input.avgPrice!),
      )[0]!;
      const sameAsLowest =
        closest.id === lowest.id && closest.sourceType === lowest.sourceType;
      if (sameAsLowest) {
        const low = recommendations.find(
          (r) => r.id === `mkt-low-${lowest.sourceType}-${lowest.id}`,
        );
        if (low) low.reason = "هم ارزان‌ترین و هم نزدیک به میانگین قابل‌مقایسه";
      } else {
        recommendations.push({
          id: `mkt-avg-${closest.sourceType}-${closest.id}`,
          type: "closest_to_avg",
          title: closest.title,
          reason: "نزدیک‌ترین قیمت واحد به میانگین قابل‌مقایسه",
          sourceType: closest.sourceType,
          sourceId: String(closest.id),
          href: closest.href,
          price: closest.price ?? undefined,
          unit: closest.unit ?? undefined,
          cityId: closest.cityId ?? undefined,
        });
      }
    }
  } else if (priced.length > 0) {
    // Ads/raw priced — no fair unit avg claims.
    const lowest = [...priced].sort((a, b) => (a.price ?? 0) - (b.price ?? 0))[0]!;
    recommendations.push({
      id: `mkt-low-${lowest.sourceType}-${lowest.id}`,
      type: "lowest_listed_offer",
      title: lowest.title,
      reason:
        priced.length === 1
          ? "تنها عرضهٔ مرتبط با قیمت اعلام‌شده"
          : `ارزان‌ترین بین ${priced.length.toLocaleString("fa-IR")} عرضهٔ دارای قیمت`,
      sourceType: lowest.sourceType,
      sourceId: String(lowest.id),
      href: lowest.href,
      price: lowest.price ?? undefined,
      unit: lowest.unit ?? undefined,
      cityId: lowest.cityId ?? undefined,
    });
  }

  const supplierPool =
    input.primarySuppliers.length > 0 ? input.primarySuppliers : input.allSuppliers;
  // Prefer verified; do not promote unverified as "verified".
  const verified = supplierPool.find((o) => (o.trustLevel ?? 0) >= 2);
  if (verified) {
    recommendations.push({
      id: `mkt-verified-${verified.id}`,
      type: "verified_supplier",
      title: verified.title,
      reason: "تأمین‌کننده تأییدشده مرتبط با جستجو",
      sourceType: "supplier_listing",
      sourceId: String(verified.id),
      href: verified.href,
      caveats: verified.price == null ? ["نیازمند استعلام"] : undefined,
    });
  } else if (supplierPool[0] && recommendations.length === 0) {
    const fallback = supplierPool[0];
    recommendations.push({
      id: `mkt-supplier-${fallback.id}`,
      type: "verified_supplier",
      title: fallback.title,
      reason: "تأمین‌کننده مرتبط؛ وضعیت تأیید را بررسی کن",
      sourceType: "supplier_listing",
      sourceId: String(fallback.id),
      href: fallback.href,
      caveats: ["تأییدنشده", fallback.price == null ? "نیازمند استعلام" : ""].filter(Boolean),
    });
  }

  const special = input.specialSales.find((s) => {
    if (!qNorm) return false;
    return normalizeNeedle(s.title).includes(qNorm);
  });
  if (special) {
    const alreadyPicked = recommendations.some(
      (r) =>
        (r.sourceType === "farmer_product" || r.sourceType === "promotion") &&
        r.sourceId === String(special.id),
    );
    if (!alreadyPicked) {
      recommendations.push({
        id: `mkt-special-${special.id}`,
        type: "special_sale",
        title: special.title,
        reason: "فروش ویژه مرتبط با جستجو",
        sourceType: "promotion",
        sourceId: String(special.id),
        href: special.href,
        price: special.price ?? undefined,
      });
    }
  }

  return {
    recommendations: selectHandoffStripRecommendations(
      dedupeRecommendations(recommendations),
      { avgReliable: input.avgReliable },
    ),
    warnings,
  };
}

/**
 * Strip quality bar: up to 3 strong cards, no padding, evidence-backed only.
 */
export function selectHandoffStripRecommendations(
  rows: CompareRecommendation[],
  opts: { avgReliable: boolean },
): CompareRecommendation[] {
  const filtered: CompareRecommendation[] = [];
  const seenKey = new Set<string>();
  const seenTitle = new Set<string>();

  for (const row of rows) {
    if (filtered.length >= 3) break;

    // Never show closest_to_avg without a reliable fair avg.
    if (row.type === "closest_to_avg" && !opts.avgReliable) continue;

    // Unverified suppliers are not "strong" strip cards — omit entirely.
    if (
      row.type === "verified_supplier" &&
      (row.caveats ?? []).some((c) => c.includes("تأییدنشده"))
    ) {
      continue;
    }

    // Require a non-empty evidence reason.
    if (!row.reason?.trim()) continue;

    const idKey = `${row.sourceType}:${row.sourceId}`;
    if (seenKey.has(idKey)) continue;

    const titleKey = normalizeCompareNeedle(row.title);
    if (titleKey && seenTitle.has(titleKey)) continue;

    seenKey.add(idKey);
    if (titleKey) seenTitle.add(titleKey);
    filtered.push(row);
  }

  return filtered;
}

export function classifyFreshness(observedAt: string): "current" | "stale" {
  return daysSince(observedAt) > STALE_DAYS ? "stale" : "current";
}
