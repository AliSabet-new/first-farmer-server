import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import { marketHubs, marketHubTrackedItems, marketPriceSnapshots, priceCommodities, priceCommodityVariants } from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { classifiedListingServiceInstance } from "@modules/classified-listing";
import { ownerProductServiceInstance } from "@modules/owner-product";
import { businessServiceInstance } from "@modules/business";
import { marketPriceServiceInstance } from "@modules/market-price";
import {
  buildCompareInsights,
  buildMarketplaceInsights,
  classifyFreshness,
  classifyMarketplaceIntent,
  computeFairMarketplaceAvg,
  computeHubAvgPrice,
  isInBandOffer,
  isPricedOffer,
  meanPositive,
  type CompareHubPrice,
  type CompareOfferSummary,
  type MarketplacePrimaryGroup,
} from "@modules/compare/compare.insights";
import { normalizeCompareNeedle, titleMatchStrength } from "@modules/compare/compare.normalize";
import {
  emptyLaneProbe,
  judgmentLineForLane,
  scoreMarketplaceLanes,
  type LaneProbeDetail,
  type MarketplaceLaneProbeMap,
} from "@modules/compare/compare.routing";
import type {
  CompareHandoffInsightsQuerySchemaType,
  CompareHomeQuerySchemaType,
  CompareOverviewQuerySchemaType,
  CompareSearchQuerySchemaType,
} from "@modules/compare/compare.dto";

const MARKET_SEARCH_LIMIT = 8;
const MARKETPLACE_GROUP_LIMIT = 6;
const PROBE_LIMIT = 6;
/** Probe freshness window (days) — softer than hub STALE_DAYS. */
const PROBE_FRESH_DAYS = 14;

const MARKETPLACE_PRIMARY_GROUPS = [
  "products",
  "ads",
  "inputsSuppliers",
  "equipmentSuppliers",
  "productSuppliers",
] as const satisfies readonly MarketplacePrimaryGroup[];

function isMarketplacePrimaryGroup(value: string): value is MarketplacePrimaryGroup {
  return (MARKETPLACE_PRIMARY_GROUPS as readonly string[]).includes(value);
}

function normalizeNeedle(value: string) {
  return normalizeCompareNeedle(value);
}

function isProbeFresh(value: unknown): boolean {
  if (value == null) return false;
  const raw =
    value instanceof Date
      ? value.toISOString().slice(0, 10)
      : String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}/.test(raw)) return false;
  const then = Date.parse(`${raw}T00:00:00Z`);
  if (!Number.isFinite(then)) return false;
  const ageDays = (Date.now() - then) / (24 * 60 * 60 * 1000);
  return ageDays >= 0 && ageDays <= PROBE_FRESH_DAYS;
}

function countTitleMatches(titles: string[], q: string) {
  let exactMatchCount = 0;
  let containsMatchCount = 0;
  for (const title of titles) {
    const strength = titleMatchStrength(title, q);
    if (strength === "exact") exactMatchCount += 1;
    else if (strength === "contains") containsMatchCount += 1;
  }
  return { exactMatchCount, containsMatchCount };
}

function probeFromProductRows(rows: Array<Record<string, unknown>>, q: string): LaneProbeDetail {
  const pricedCount = rows.filter((row) => {
    if (row.isNegotiable) return false;
    const price = Number(row.price);
    return Number.isFinite(price) && price > 0;
  }).length;
  const titles = rows.map((row) => String(row.title ?? ""));
  const { exactMatchCount, containsMatchCount } = countTitleMatches(titles, q);
  const freshCount = rows.filter(
    (row) => isProbeFresh(row.publishedAt ?? row.updatedAt ?? row.createdAt),
  ).length;
  return {
    hitCount: rows.length,
    pricedCount,
    verifiedCount: 0,
    catalogMatchCount: 0,
    exactMatchCount,
    containsMatchCount,
    freshCount,
  };
}

function probeFromAdRows(rows: Array<Record<string, unknown>>, q: string): LaneProbeDetail {
  const pricedCount = rows.filter((row) => {
    if (row.isNegotiable) return false;
    const price = Number(row.price);
    return Number.isFinite(price) && price > 0;
  }).length;
  const titles = rows.map((row) => String(row.title ?? ""));
  const { exactMatchCount, containsMatchCount } = countTitleMatches(titles, q);
  const freshCount = rows.filter(
    (row) => isProbeFresh(row.publishedAt ?? row.updatedAt ?? row.createdAt),
  ).length;
  return {
    hitCount: rows.length,
    pricedCount,
    verifiedCount: 0,
    catalogMatchCount: 0,
    exactMatchCount,
    containsMatchCount,
    freshCount,
  };
}

function probeFromSupplierRows(rows: Array<Record<string, unknown>>, q: string): LaneProbeDetail {
  const needle = normalizeNeedle(q);
  let verifiedCount = 0;
  let catalogMatchCount = 0;
  const names: string[] = [];
  for (const row of rows) {
    if (Number(row.trustLevel ?? 0) >= 2) verifiedCount += 1;
    const name = String(row.name ?? "");
    names.push(name);
    const nameNeedle = normalizeNeedle(name);
    if (needle && (!nameNeedle || !nameNeedle.includes(needle))) catalogMatchCount += 1;
  }
  const { exactMatchCount, containsMatchCount } = countTitleMatches(names, q);
  const freshCount = rows.filter(
    (row) => isProbeFresh(row.publishedAt ?? row.updatedAt ?? row.createdAt),
  ).length;
  return {
    hitCount: rows.length,
    pricedCount: 0,
    verifiedCount,
    catalogMatchCount,
    exactMatchCount,
    containsMatchCount,
    freshCount,
  };
}

function toPositivePrice(value: string | number | null | undefined): number | null {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return numeric;
}

function normalizeDate(value: string | Date) {
  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(value).slice(0, 10);
}

function toPositiveWeight(value: string | number | null | undefined): number | null {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return numeric;
}

function mapProductOffer(row: Record<string, unknown>, fallbackUnit: string | null = null): CompareOfferSummary {
  return {
    id: Number(row.id),
    sourceType: "farmer_product",
    title: String(row.title ?? "محصول"),
    href: `/products/${row.id}`,
    price: row.isNegotiable ? null : toPositivePrice(row.price as string | null),
    weight: toPositiveWeight(row.weight as string | number | null),
    unit: row.weightUnit != null ? String(row.weightUnit) : fallbackUnit,
    coverImage: (row.coverImage as string | null) ?? null,
    cityId: (row.cityId as number | null) ?? null,
    cityName: (row.cityName as string | null) ?? null,
    observedAt: row.publishedAt ? normalizeDate(row.publishedAt as string | Date) : null,
    quoteRequired: Boolean(row.isNegotiable),
    isSpecialSale: Number(row.promotionTier ?? 0) > 0,
    promotionUntil: row.promotionUntil ? String(row.promotionUntil) : null,
  };
}

function mapAdOffer(row: Record<string, unknown>): CompareOfferSummary {
  return {
    id: Number(row.id),
    sourceType: "classified_ad",
    title: String(row.title ?? "آگهی"),
    href: `/ads/${row.id}`,
    price: row.isNegotiable ? null : toPositivePrice(row.price as string | null),
    weight: null,
    unit: null,
    coverImage: (row.coverImage as string | null) ?? null,
    cityId: (row.cityId as number | null) ?? null,
    cityName: (row.cityName as string | null) ?? null,
    observedAt: row.publishedAt ? normalizeDate(row.publishedAt as string | Date) : null,
    quoteRequired: Boolean(row.isNegotiable) || row.price == null,
    isSpecialSale: Number(row.promotionTier ?? 0) > 0,
    promotionUntil: row.promotionUntil ? String(row.promotionUntil) : null,
  };
}

function mapSupplierOffer(row: Record<string, unknown>, basePath: string): CompareOfferSummary {
  return {
    id: Number(row.id),
    sourceType: "supplier_listing",
    title: String(row.name ?? "تأمین‌کننده"),
    href: `${basePath}/${row.slug}`,
    price: null,
    weight: null,
    unit: null,
    coverImage: (row.coverPath as string | null) ?? (row.logoPath as string | null) ?? null,
    cityId: (row.cityId as number | null) ?? null,
    cityName: (row.cityName as string | null) ?? null,
    observedAt: row.publishedAt ? normalizeDate(row.publishedAt as string | Date) : null,
    trustLevel: (row.trustLevel as number | null) ?? null,
    quoteRequired: true,
  };
}

function dedupeOffers(offers: CompareOfferSummary[]): CompareOfferSummary[] {
  const seen = new Set<string>();
  const out: CompareOfferSummary[] = [];
  for (const offer of offers) {
    const key = `${offer.sourceType}:${offer.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(offer);
  }
  return out;
}

export class CompareService {
  constructor(private readonly db: DBService) {}

  async getHome(query: CompareHomeQuerySchemaType) {
    const [landing] = await Promise.all([marketPriceServiceInstance.listLanding({ hubLimit: 6, itemsPerHub: 6 })]);

    const movers = [...landing.items]
      .filter((item) => item.changePercent != null)
      .sort((a, b) => Math.abs(b.changePercent ?? 0) - Math.abs(a.changePercent ?? 0))
      .slice(0, query.limit)
      .map((item) => ({
        trackedItemId: item.trackedItemId,
        commodityId: item.commodityId,
        commodityName: item.commodityName,
        commodityIcon: item.commodityIcon,
        hubName: item.hubName,
        unit: item.unit,
        maxPrice: toPositivePrice(item.maxPrice),
        changePercent: item.changePercent,
        href: `/compare/${item.trackedItemId}`,
      }));

    const [productSpecials, adSpecials] = await Promise.all([
      ownerProductServiceInstance.listSpecialSalesForLanding(6).catch(() => []),
      classifiedListingServiceInstance.listSpecialSalesForLanding(6).catch(() => []),
    ]);

    return {
      movers,
      hubs: landing.hubs.map((h) => ({
        id: h.id,
        name: h.name,
        slug: (h as { slug?: string }).slug ?? String(h.id),
      })),
      specialSales: {
        products: productSpecials.slice(0, 6),
        ads: adSpecials.slice(0, 6),
      },
      suggestions: null,
      meta: { generatedAt: new Date().toISOString() },
    };
  }

  /** Market-only disambiguation list for the picker page. */
  async search(query: CompareSearchQuerySchemaType) {
    const q = query.q.trim();
    const rows = await marketPriceServiceInstance.searchTrackedCommodities(q, MARKET_SEARCH_LIMIT);
    return rows.map((row) => ({
      trackedItemId: row.trackedItemId,
      hubId: row.hubId,
      hubName: row.hubName,
      commodityId: row.commodityId,
      commodityName: row.commodityName,
      commodityIcon: row.commodityIcon,
      unit: row.unit,
      variantId: row.variantId,
      variantName: row.variantName,
      href: `/compare/${row.trackedItemId}?name=${encodeURIComponent(row.commodityName)}`,
    }));
  }

  async resolve(query: CompareSearchQuerySchemaType) {
    const q = query.q.trim();
    const marketRows = await marketPriceServiceInstance.searchTrackedCommodities(q, MARKET_SEARCH_LIMIT).catch(() => []);

    const marketHits = marketRows.map((row) => ({
      trackedItemId: row.trackedItemId,
      commodityName: row.commodityName,
      commodityIcon: row.commodityIcon,
      hubName: row.hubName,
      variantName: row.variantName,
      href: `/compare/${row.trackedItemId}?name=${encodeURIComponent(row.commodityName)}`,
    }));

    if (marketHits.length === 1) {
      return {
        q,
        marketHits,
        hasMarketplaceSignal: false,
        destination: "pulse" as const,
        primaryTrackedItemId: marketHits[0]!.trackedItemId,
      };
    }

    if (marketHits.length > 1) {
      return {
        q,
        marketHits,
        hasMarketplaceSignal: false,
        destination: "picker" as const,
      };
    }

    const probes = await this.probeMarketplaceLanesDetailed(q);
    const intent = classifyMarketplaceIntent(q);
    const routed = scoreMarketplaceLanes(q, probes, intent);
    const hasMarketplaceSignal =
      routed.destination === "handoff" || routed.destination === "clarify";

    return {
      q,
      marketHits: [],
      hasMarketplaceSignal,
      destination: routed.destination,
      confidence: routed.confidence,
      ...(routed.href ? { href: routed.href } : {}),
      ...(routed.primaryLane ? { primaryLane: routed.primaryLane } : {}),
      alternates: routed.alternates,
      clarifyOptions: routed.clarifyOptions,
    };
  }

  async getHandoffInsights(query: CompareHandoffInsightsQuerySchemaType) {
    const q = query.q.trim();
    const laneOverride =
      query.lane && isMarketplacePrimaryGroup(query.lane) ? query.lane : undefined;
    const pulse = await this.getMarketplace({ q }, laneOverride);
    const recommendations = pulse.recommendations.slice(0, 3);
    const verifiedSupplierCount = recommendations.filter(
      (r) => r.type === "verified_supplier",
    ).length;
    const judgment = judgmentLineForLane({
      lane: pulse.primaryGroup,
      recommendationCount: recommendations.length,
      avgReliable: pulse.summary.avgReliable,
      verifiedSupplierCount,
      sparseHint: pulse.summary.sparseHint ?? null,
    });

    return {
      q,
      lane: pulse.primaryGroup,
      intent: pulse.intent,
      recommendations,
      judgment,
      summary: {
        avgPrice: pulse.summary.avgPrice,
        avgReliable: pulse.summary.avgReliable,
        avgUnitLabel: pulse.summary.avgUnitLabel ?? null,
        sparseHint: pulse.summary.sparseHint ?? null,
        weak: recommendations.length === 0,
      },
    };
  }

  async getOverview(query: CompareOverviewQuerySchemaType) {
    const resolved = await this.resolveCommodity(query);
    if (!resolved) {
      throw new AppError("کالای مورد نظر یافت نشد.", 404);
    }

    const search = resolved.commodityName;
    const cityId = query.cityId;
    const partialErrors: string[] = [];

    const hubPrices = await this.collectHubPrices(resolved.commodityId, resolved.variantId).catch((err) => {
      partialErrors.push("hubs");
      console.error(err);
      return [] as CompareHubPrice[];
    });

    // Market-price pulse: products only (no ads / suppliers on this page).
    const [farmerProducts, productSpecials] = await Promise.all([
      ownerProductServiceInstance
        .listFeed({
          page: 0,
          limit: 24,
          sort: "newest",
          search,
          cityId,
          hasLocation: undefined,
        })
        .then((r) => r.data)
        .catch(() => {
          partialErrors.push("farmerProducts");
          return [];
        }),
      ownerProductServiceInstance.listSpecialSalesForLanding(8).catch(() => []),
    ]);

    const farmerOffers = dedupeOffers(
      (farmerProducts as Array<Record<string, unknown>>).map((row) => mapProductOffer(row, resolved.unit)),
    );
    const adOffers: CompareOfferSummary[] = [];
    const supplierOffers: CompareOfferSummary[] = [];

    const specialSales: CompareOfferSummary[] = (productSpecials as Array<Record<string, unknown>>).slice(0, 6).map((row) => ({
      ...mapProductOffer(row),
      isSpecialSale: true,
      title: String(row.title ?? "فروش ویژه"),
    }));

    const hubMins = hubPrices.map((h) => h.minPrice).filter((p) => p > 0);
    const hubMaxes = hubPrices.map((h) => h.maxPrice).filter((p) => p > 0);
    const hubRefs = hubPrices.map((h) => h.referencePrice).filter((p): p is number => p != null && p > 0);
    const hasBand = hubMins.length > 0 && hubMaxes.length > 0;
    const hubMin = hasBand ? Math.min(...hubMins) : null;
    const hubMax = hasBand ? Math.max(...hubMaxes) : null;
    const avgPrice = computeHubAvgPrice(hubPrices);

    const focusedHub = hubPrices.find((h) => h.trackedItemId === resolved.trackedItemId) ?? hubPrices[0];
    const referencePrice =
      focusedHub?.referencePrice ?? (hubRefs.length > 0 ? Math.round(hubRefs.reduce((a, b) => a + b, 0) / hubRefs.length) : null);

    const splitOffers = (offers: CompareOfferSummary[]) => {
      const inBand: CompareOfferSummary[] = [];
      const outOfBand: CompareOfferSummary[] = [];
      for (const offer of offers) {
        if (hasBand) {
          if (isInBandOffer(offer, hubMin, hubMax)) inBand.push(offer);
          else outOfBand.push(offer);
        } else if (isPricedOffer(offer)) {
          inBand.push(offer);
        } else {
          outOfBand.push(offer);
        }
      }
      return { inBand, outOfBand };
    };

    const farmerSplit = splitOffers(farmerOffers);
    const adSplit = splitOffers(adOffers);

    const inBandPriced = [...farmerSplit.inBand, ...adSplit.inBand].filter(isPricedOffer);
    const offerAvg = meanPositive(inBandPriced.map((o) => o.price!));
    const outOfBandCount = farmerSplit.outOfBand.length + adSplit.outOfBand.length;
    const pricedCount = [...farmerOffers, ...adOffers].filter(isPricedOffer).length;

    const insightOffers = [...farmerSplit.inBand, ...adSplit.inBand, ...supplierOffers];
    const inBandSpecials = hasBand
      ? specialSales.filter((s) => isInBandOffer(s, hubMin, hubMax))
      : specialSales.filter((s) => isPricedOffer(s) || s.isSpecialSale);

    const { recommendations, warnings } = buildCompareInsights({
      commodityName: resolved.commodityName,
      unit: resolved.unit,
      hubPrices,
      offers: insightOffers,
      specialSales: inBandSpecials.length > 0 ? inBandSpecials : [],
      avgTarget: avgPrice ?? referencePrice,
      hubMin,
      hubMax,
    });

    const changeSummary =
      hubPrices.find((h) => h.changePercent != null) != null
        ? {
            direction:
              (hubPrices.find((h) => h.changePercent != null)?.changePercent ?? 0) > 0
                ? ("up" as const)
                : (hubPrices.find((h) => h.changePercent != null)?.changePercent ?? 0) < 0
                  ? ("down" as const)
                  : ("unchanged" as const),
            changePercent: hubPrices.find((h) => h.changePercent != null)?.changePercent ?? 0,
            periodLabel: "نسبت به مبنای ثبت‌شده",
            sampleCount: hubPrices.filter((h) => h.changePercent != null).length,
          }
        : undefined;

    return {
      commodity: {
        id: String(resolved.commodityId),
        trackedItemId: resolved.trackedItemId,
        name: resolved.commodityName,
        icon: resolved.commodityIcon,
        unit: resolved.unit,
        grade: resolved.variantName,
      },
      hubPrices,
      changeSummary,
      hubSummary: hasBand
        ? {
            minPrice: hubMin!,
            maxPrice: hubMax!,
            referencePrice,
            avgPrice,
            hubCount: hubPrices.length,
          }
        : null,
      offerSummary: {
        avgPrice: offerAvg,
        inBandCount: farmerSplit.inBand.length + adSplit.inBand.length,
        outOfBandCount,
        pricedCount,
      },
      offers: {
        farmerProducts: farmerSplit.inBand,
        ads: adSplit.inBand,
        supplierListings: supplierOffers,
        outOfBand: {
          farmerProducts: farmerSplit.outOfBand,
          ads: adSplit.outOfBand,
        },
      },
      specialSales: inBandSpecials.length > 0 ? inBandSpecials : specialSales.slice(0, 0),
      recommendations,
      warnings,
      meta: {
        generatedAt: new Date().toISOString(),
        cityId: cityId ?? undefined,
        dataCoverage: partialErrors.length === 0 ? ("good" as const) : ("partial" as const),
        partialErrors,
      },
    };
  }

  async getMarketplace(query: CompareSearchQuerySchemaType, laneOverride?: MarketplacePrimaryGroup) {
    const q = query.q.trim();
    const partialErrors: string[] = [];

    const [products, ads, inputs, equipment, productSuppliers, productSpecials] = await Promise.all([
      ownerProductServiceInstance
        .listFeed({
          page: 0,
          limit: MARKETPLACE_GROUP_LIMIT,
          sort: "newest",
          search: q,
        })
        .then((r) => r.data)
        .catch((err) => {
          partialErrors.push("products");
          console.error(err);
          return [];
        }),
      classifiedListingServiceInstance
        .listFeed({
          page: 0,
          limit: MARKETPLACE_GROUP_LIMIT,
          sort: "newest",
          search: q,
        })
        .then((r) => r.data)
        .catch((err) => {
          partialErrors.push("ads");
          console.error(err);
          return [];
        }),
      businessServiceInstance
        .listPublic("INPUTS", {
          page: 0,
          limit: MARKETPLACE_GROUP_LIMIT,
          search: q,
          sort: "default",
        })
        .then((r) => r.data)
        .catch((err) => {
          partialErrors.push("inputs");
          console.error(err);
          return [];
        }),
      businessServiceInstance
        .listPublic("EQUIPMENT", {
          page: 0,
          limit: MARKETPLACE_GROUP_LIMIT,
          search: q,
          sort: "default",
        })
        .then((r) => r.data)
        .catch((err) => {
          partialErrors.push("equipment");
          console.error(err);
          return [];
        }),
      businessServiceInstance
        .listPublic("PRODUCT", {
          page: 0,
          limit: MARKETPLACE_GROUP_LIMIT,
          search: q,
          sort: "default",
        })
        .then((r) => r.data)
        .catch((err) => {
          partialErrors.push("productSuppliers");
          console.error(err);
          return [];
        }),
      ownerProductServiceInstance.listSpecialSalesForLanding(6).catch(() => []),
    ]);

    const productOffers = dedupeOffers((products as Array<Record<string, unknown>>).map((row) => mapProductOffer(row)));
    const adOffers = dedupeOffers((ads as Array<Record<string, unknown>>).map(mapAdOffer));
    const inputOffers = dedupeOffers(
      (inputs as Array<Record<string, unknown>>).map((row) => mapSupplierOffer(row, "/inputs-suppliers")),
    );
    const equipmentOffers = dedupeOffers(
      (equipment as Array<Record<string, unknown>>).map((row) => mapSupplierOffer(row, "/equipment-suppliers")),
    );
    const productSupplierOffers = dedupeOffers(
      (productSuppliers as Array<Record<string, unknown>>).map((row) => mapSupplierOffer(row, "/product-suppliers")),
    );
    const specialSales = (productSpecials as Array<Record<string, unknown>>)
      .slice(0, 8)
      .map((row) => ({ ...mapProductOffer(row), isSpecialSale: true }));

    const intent = classifyMarketplaceIntent(q);

    const allGroups = {
      products: productOffers,
      ads: adOffers,
      inputsSuppliers: inputOffers,
      equipmentSuppliers: equipmentOffers,
      productSuppliers: productSupplierOffers,
    };

    const ctaForGroup = (group: MarketplacePrimaryGroup): { label: string; href: string } => {
      if (group === "ads") return { label: "همه آگهی‌ها", href: "/ads" };
      if (group === "productSuppliers") {
        return { label: "همه تأمین‌کننده‌های محصول", href: "/product-suppliers" };
      }
      if (group === "inputsSuppliers") {
        return { label: "همه تأمین‌کننده‌های نهاده", href: "/inputs-suppliers" };
      }
      if (group === "equipmentSuppliers") {
        return { label: "همه تأمین‌کننده‌های تجهیزات", href: "/equipment-suppliers" };
      }
      return { label: "همه محصولات", href: "/products" };
    };

    let primaryGroup: MarketplacePrimaryGroup;
    if (laneOverride) {
      primaryGroup = laneOverride;
    } else if (intent === "inputs") {
      primaryGroup = "inputsSuppliers";
    } else if (intent === "equipment") {
      primaryGroup = "equipmentSuppliers";
    } else {
      const generalOrder: MarketplacePrimaryGroup[] = [
        "products",
        "ads",
        "productSuppliers",
        "inputsSuppliers",
        "equipmentSuppliers",
      ];
      primaryGroup = generalOrder.find((key) => allGroups[key].length > 0) ?? "products";
    }

    // If intent primary is empty, fall back to first non-empty group.
    if (!laneOverride && allGroups[primaryGroup].length === 0) {
      const fallbackOrder: MarketplacePrimaryGroup[] = [
        "products",
        "ads",
        "inputsSuppliers",
        "equipmentSuppliers",
        "productSuppliers",
      ];
      const hit = fallbackOrder.find((key) => allGroups[key].length > 0);
      if (hit) primaryGroup = hit;
    }

    const primaryCta = ctaForGroup(primaryGroup);

    // Single-lane response: only the chosen group is exposed.
    const groups = {
      products: primaryGroup === "products" ? productOffers : [],
      ads: primaryGroup === "ads" ? adOffers : [],
      inputsSuppliers: primaryGroup === "inputsSuppliers" ? inputOffers : [],
      equipmentSuppliers: primaryGroup === "equipmentSuppliers" ? equipmentOffers : [],
      productSuppliers: primaryGroup === "productSuppliers" ? productSupplierOffers : [],
    };

    const primaryOffers = allGroups[primaryGroup];
    const isProductLane = primaryGroup === "products";
    const isAdLane = primaryGroup === "ads";
    const isSupplierLane =
      primaryGroup === "inputsSuppliers" || primaryGroup === "equipmentSuppliers" || primaryGroup === "productSuppliers";

    const laneProducts = isProductLane ? productOffers : [];
    const laneAds = isAdLane ? adOffers : [];
    const fairAvg = isProductLane
      ? computeFairMarketplaceAvg(laneProducts)
      : {
          avgPrice: null as number | null,
          avgUnitLabel: null as "KG" | "PACK" | "COUNT" | null,
          fairOffers: [] as ReturnType<typeof computeFairMarketplaceAvg>["fairOffers"],
          avgReliable: false,
        };
    const { avgPrice, avgUnitLabel, fairOffers, avgReliable } = fairAvg;
    const priced = [...laneProducts, ...laneAds].filter(isPricedOffer);

    const primarySuppliers = isSupplierLane ? primaryOffers : [];

    const { recommendations, warnings } = buildMarketplaceInsights({
      query: q,
      products: laneProducts,
      ads: laneAds,
      primarySuppliers,
      allSuppliers: primarySuppliers,
      specialSales: isProductLane ? specialSales : [],
      avgReliable,
      avgPrice,
      fairOffers,
    });

    const totalHits = primaryOffers.length;

    let subtitle: string;
    if (totalHits === 0) {
      subtitle = "هنوز نتیجهٔ زنده‌ای پیدا نشد؛ از مسیر پایین بازار را ادامه بده.";
    } else if (isSupplierLane) {
      subtitle =
        primaryGroup === "inputsSuppliers"
          ? "یک مسیر انتخاب شد: تأمین‌کننده‌های نهاده مرتبط با جستجو."
          : primaryGroup === "equipmentSuppliers"
            ? "یک مسیر انتخاب شد: تأمین‌کننده‌های تجهیزات مرتبط با جستجو."
            : "یک مسیر انتخاب شد: تأمین‌کننده‌های محصول مرتبط با جستجو.";
    } else if (isAdLane) {
      subtitle = "یک مسیر انتخاب شد: آگهی‌های مرتبط با جستجو.";
    } else if (!avgReliable && totalHits <= 2) {
      subtitle =
        totalHits === 1
          ? "یک نتیجهٔ مرتبط پیدا شد — جزئیات را در پیشنهادها و لیست ببین."
          : "نتایج محدودی پیدا شد — برای تصمیم، همان موارد را بررسی کن.";
    } else if (avgReliable) {
      subtitle = "پیشنهاد بر اساس قیمت‌های قابل‌مقایسه در همین مسیر.";
    } else {
      subtitle = "یک مسیر انتخاب شد: محصولات مرتبط با جستجو.";
    }

    const supplierSparse = isSupplierLane && totalHits > 0 ? "قیمت این مسیر با استعلام از تأمین‌کننده نهایی می‌شود." : null;

    return {
      query: q,
      mode: "marketplace" as const,
      intent,
      headline: `راهنمای بازار «${q}»`,
      badge: "خرید از بازار",
      subtitle,
      primaryGroup,
      primaryCta,
      summary: {
        avgPrice,
        avgReliable,
        avgUnitLabel,
        pricedCount: priced.length,
        fairPricedCount: fairOffers.length,
        productCount: groups.products.length,
        adCount: groups.ads.length,
        inputsCount: groups.inputsSuppliers.length,
        equipmentCount: groups.equipmentSuppliers.length,
        productSupplierCount: groups.productSuppliers.length,
        sparseHint: isSupplierLane
          ? supplierSparse
          : !avgReliable
            ? fairOffers.length === 0 && priced.length === 0
              ? "برای این جستجو قیمت عمومی کمی هست؛ بیشتر موارد با استعلام نهایی می‌شوند."
              : fairOffers.length === 0 && priced.length > 0
                ? "قیمت‌ها قابل‌مقایسه نیستند (واحد یا مقدار ناقص)؛ میانگین نشان داده نمی‌شود."
                : fairOffers.length === 1
                  ? "فقط یک قیمت قابل‌مقایسه پیدا شد؛ هنوز برای میانگین کافی نیست."
                  : fairOffers.length > 0
                    ? "قیمت‌های قابل‌مقایسه هنوز کم‌اند؛ میانگین وقتی داده بیشتر شود فعال می‌شود."
                    : null
            : null,
      },
      recommendations,
      warnings,
      groups,
      meta: {
        generatedAt: new Date().toISOString(),
        partialErrors,
        dataCoverage: partialErrors.length === 0 ? ("good" as const) : ("partial" as const),
      },
    };
  }

  private async probeMarketplaceLanesDetailed(q: string): Promise<MarketplaceLaneProbeMap> {
    const [products, ads, inputs, equipment, productSuppliers] = await Promise.all([
      ownerProductServiceInstance
        .listFeed({ page: 0, limit: PROBE_LIMIT, sort: "newest", search: q })
        .then((r) => probeFromProductRows(r.data as Array<Record<string, unknown>>, q))
        .catch(() => emptyLaneProbe(true)),
      classifiedListingServiceInstance
        .listFeed({ page: 0, limit: PROBE_LIMIT, sort: "newest", search: q })
        .then((r) => probeFromAdRows(r.data as Array<Record<string, unknown>>, q))
        .catch(() => emptyLaneProbe(true)),
      businessServiceInstance
        .listPublic("INPUTS", { page: 0, limit: PROBE_LIMIT, search: q, sort: "default" })
        .then((r) => probeFromSupplierRows(r.data as Array<Record<string, unknown>>, q))
        .catch(() => emptyLaneProbe(true)),
      businessServiceInstance
        .listPublic("EQUIPMENT", { page: 0, limit: PROBE_LIMIT, search: q, sort: "default" })
        .then((r) => probeFromSupplierRows(r.data as Array<Record<string, unknown>>, q))
        .catch(() => emptyLaneProbe(true)),
      businessServiceInstance
        .listPublic("PRODUCT", { page: 0, limit: PROBE_LIMIT, search: q, sort: "default" })
        .then((r) => probeFromSupplierRows(r.data as Array<Record<string, unknown>>, q))
        .catch(() => emptyLaneProbe(true)),
    ]);

    return {
      products,
      ads,
      inputsSuppliers: inputs,
      equipmentSuppliers: equipment,
      productSuppliers,
    };
  }

  private async resolveCommodity(query: CompareOverviewQuerySchemaType) {
    if (query.trackedItemId != null) {
      const [row] = await this.db.instance
        .select({
          trackedItemId: marketHubTrackedItems.id,
          commodityId: marketHubTrackedItems.commodityId,
          variantId: marketHubTrackedItems.variantId,
          commodityName: priceCommodities.name,
          commodityIcon: priceCommodities.icon,
          unit: priceCommodities.unit,
          variantName: priceCommodityVariants.name,
        })
        .from(marketHubTrackedItems)
        .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
        .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
        .where(
          and(
            eq(marketHubTrackedItems.id, query.trackedItemId),
            eq(marketHubTrackedItems.isActive, true),
            eq(priceCommodities.isActive, true),
            isNull(priceCommodities.deletedAt),
          ),
        )
        .limit(1);
      return row ?? null;
    }

    if (query.commodityId != null) {
      const [row] = await this.db.instance
        .select({
          trackedItemId: marketHubTrackedItems.id,
          commodityId: marketHubTrackedItems.commodityId,
          variantId: marketHubTrackedItems.variantId,
          commodityName: priceCommodities.name,
          commodityIcon: priceCommodities.icon,
          unit: priceCommodities.unit,
          variantName: priceCommodityVariants.name,
        })
        .from(marketHubTrackedItems)
        .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
        .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
        .where(
          and(
            eq(marketHubTrackedItems.commodityId, query.commodityId),
            eq(marketHubTrackedItems.isActive, true),
            eq(priceCommodities.isActive, true),
            isNull(priceCommodities.deletedAt),
          ),
        )
        .orderBy(asc(marketHubTrackedItems.displayOrder))
        .limit(1);
      return row ?? null;
    }

    const q = query.q?.trim();
    if (!q) return null;
    const matches = await marketPriceServiceInstance.searchTrackedCommodities(q, 1);
    const first = matches[0];
    if (!first) return null;
    return {
      trackedItemId: first.trackedItemId,
      commodityId: first.commodityId,
      variantId: first.variantId,
      commodityName: first.commodityName,
      commodityIcon: first.commodityIcon,
      unit: first.unit,
      variantName: first.variantName,
    };
  }

  private async collectHubPrices(commodityId: number, variantId: number | null): Promise<CompareHubPrice[]> {
    const tracked = await this.db.instance
      .select({
        trackedItemId: marketHubTrackedItems.id,
        hubId: marketHubTrackedItems.hubId,
        hubName: marketHubs.name,
        unit: priceCommodities.unit,
        variantId: marketHubTrackedItems.variantId,
      })
      .from(marketHubTrackedItems)
      .innerJoin(marketHubs, eq(marketHubs.id, marketHubTrackedItems.hubId))
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .where(
        and(
          eq(marketHubTrackedItems.commodityId, commodityId),
          variantId != null
            ? eq(marketHubTrackedItems.variantId, variantId)
            : or(isNull(marketHubTrackedItems.variantId), sql`1=1`),
          eq(marketHubTrackedItems.isActive, true),
          eq(marketHubs.isActive, true),
          isNull(marketHubs.deletedAt),
        ),
      );

    const hubIds = [...new Set(tracked.map((t) => t.hubId))];
    if (hubIds.length === 0) return [];

    const snapshots = await this.db.instance
      .select({
        hubId: marketPriceSnapshots.hubId,
        commodityId: marketPriceSnapshots.commodityId,
        variantId: marketPriceSnapshots.variantId,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        changePercent: marketPriceSnapshots.changePercent,
        effectiveDate: marketPriceSnapshots.effectiveDate,
      })
      .from(marketPriceSnapshots)
      .where(and(inArray(marketPriceSnapshots.hubId, hubIds), eq(marketPriceSnapshots.commodityId, commodityId)))
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const out: CompareHubPrice[] = [];
    for (const item of tracked) {
      const latest = snapshots.find(
        (s) => s.hubId === item.hubId && (item.variantId != null ? s.variantId === item.variantId : s.variantId == null),
      );
      if (!latest) continue;
      const maxPrice = toPositivePrice(latest.maxPrice);
      const minPrice = toPositivePrice(latest.minPrice);
      const referencePrice = toPositivePrice(latest.referencePrice);
      if (maxPrice == null && referencePrice == null) continue;
      const resolvedMax = maxPrice ?? referencePrice!;
      const resolvedMin = minPrice ?? resolvedMax;
      const observedAt = normalizeDate(latest.effectiveDate);
      const changeRaw = latest.changePercent != null ? Number(latest.changePercent) : null;
      out.push({
        hubId: item.hubId,
        hubName: item.hubName,
        trackedItemId: item.trackedItemId,
        minPrice: Math.min(resolvedMin, resolvedMax),
        maxPrice: Math.max(resolvedMin, resolvedMax),
        referencePrice,
        price: resolvedMax,
        unit: item.unit,
        observedAt,
        changePercent: changeRaw != null && Number.isFinite(changeRaw) ? Number(changeRaw.toFixed(2)) : null,
        freshness: classifyFreshness(observedAt),
      });
    }
    return out;
  }
}

export const compareServiceInstance = new CompareService(dbServiceInstance);
