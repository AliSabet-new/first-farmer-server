export type CompareOfferSummary = {
  id: number;
  sourceType: "farmer_product" | "classified_ad" | "supplier_listing";
  title: string;
  href: string;
  price: number | null;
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
  return value.trim().toLowerCase().replace(/\s+/g, "");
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
}) {
  const recommendations: CompareRecommendation[] = [];
  const warnings: CompareWarning[] = [];
  const priced = [...input.products, ...input.ads].filter(isPricedOffer);
  const qNorm = normalizeNeedle(input.query);

  if (priced.length > 0) {
    const lowest = [...priced].sort((a, b) => (a.price ?? 0) - (b.price ?? 0))[0]!;
    recommendations.push({
      id: `mkt-low-${lowest.sourceType}-${lowest.id}`,
      type: "lowest_listed_offer",
      title: lowest.title,
      reason: input.avgReliable
        ? `کمترین قیمت بین ${priced.length.toLocaleString("fa-IR")} عرضهٔ دارای قیمت`
        : priced.length === 1
          ? "تنها عرضهٔ مرتبط با قیمت اعلام‌شده"
          : `ارزان‌ترین بین ${priced.length.toLocaleString("fa-IR")} عرضهٔ دارای قیمت`,
      sourceType: lowest.sourceType,
      sourceId: String(lowest.id),
      href: lowest.href,
      price: lowest.price ?? undefined,
      unit: lowest.unit ?? undefined,
      cityId: lowest.cityId ?? undefined,
    });

    if (input.avgReliable && input.avgPrice != null && input.avgPrice > 0) {
      const closest = [...priced].sort(
        (a, b) =>
          Math.abs((a.price ?? 0) - input.avgPrice!) - Math.abs((b.price ?? 0) - input.avgPrice!),
      )[0]!;
      const sameAsLowest =
        closest.id === lowest.id && closest.sourceType === lowest.sourceType;
      if (sameAsLowest) {
        const low = recommendations.find(
          (r) => r.id === `mkt-low-${lowest.sourceType}-${lowest.id}`,
        );
        if (low) low.reason = "هم ارزان‌ترین و هم نزدیک به میانگین بازار زنده";
      } else {
        recommendations.push({
          id: `mkt-avg-${closest.sourceType}-${closest.id}`,
          type: "closest_to_avg",
          title: closest.title,
          reason: "نزدیک‌ترین قیمت به میانگین بازار زنده",
          sourceType: closest.sourceType,
          sourceId: String(closest.id),
          href: closest.href,
          price: closest.price ?? undefined,
          unit: closest.unit ?? undefined,
          cityId: closest.cityId ?? undefined,
        });
      }
    }
  }

  const supplierPool =
    input.primarySuppliers.length > 0 ? input.primarySuppliers : input.allSuppliers;
  const verified =
    supplierPool.find((o) => (o.trustLevel ?? 0) >= 2) ?? supplierPool[0];
  if (verified) {
    recommendations.push({
      id: `mkt-verified-${verified.id}`,
      type: "verified_supplier",
      title: verified.title,
      reason:
        (verified.trustLevel ?? 0) >= 2
          ? "تأمین‌کننده تأییدشده مرتبط با جستجو"
          : "تأمین‌کننده مرتبط؛ وضعیت تأیید را بررسی کن",
      sourceType: "supplier_listing",
      sourceId: String(verified.id),
      href: verified.href,
      caveats: verified.price == null ? ["نیازمند استعلام"] : undefined,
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

  // Sparse-price hints are rendered in the client summary strip — avoid duplicate harsh warnings.

  return { recommendations: dedupeRecommendations(recommendations), warnings };
}

export function classifyFreshness(observedAt: string): "current" | "stale" {
  return daysSince(observedAt) > STALE_DAYS ? "stale" : "current";
}
