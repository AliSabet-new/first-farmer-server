import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import {
  marketHubs,
  marketHubTrackedItems,
  marketPriceSnapshots,
  priceCommodities,
  priceCommodityVariants,
} from "@/config";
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
  computeHubAvgPrice,
  isInBandOffer,
  isPricedOffer,
  meanPositive,
  MIN_PRICED_FOR_AVG,
  type CompareHubPrice,
  type CompareOfferSummary,
  type MarketplacePrimaryGroup,
} from "@modules/compare/compare.insights";
import type {
  CompareHomeQuerySchemaType,
  CompareOverviewQuerySchemaType,
  CompareSearchQuerySchemaType,
} from "@modules/compare/compare.dto";

const MARKET_SEARCH_LIMIT = 8;
const MARKETPLACE_GROUP_LIMIT = 6;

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

function mapProductOffer(
  row: Record<string, unknown>,
  fallbackUnit: string | null = null,
): CompareOfferSummary {
  return {
    id: Number(row.id),
    sourceType: "farmer_product",
    title: String(row.title ?? "محصول"),
    href: `/products/${row.id}`,
    price: row.isNegotiable ? null : toPositivePrice(row.price as string | null),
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

function mapSupplierOffer(
  row: Record<string, unknown>,
  basePath: string,
): CompareOfferSummary {
  return {
    id: Number(row.id),
    sourceType: "supplier_listing",
    title: String(row.name ?? "تأمین‌کننده"),
    href: `${basePath}/${row.slug}`,
    price: null,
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
    const [landing] = await Promise.all([
      marketPriceServiceInstance.listLanding({ hubLimit: 6, itemsPerHub: 6 }),
    ]);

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
    const marketRows = await marketPriceServiceInstance
      .searchTrackedCommodities(q, MARKET_SEARCH_LIMIT)
      .catch(() => []);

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

    const hasMarketplaceSignal = await this.probeMarketplace(q);
    return {
      q,
      marketHits: [],
      hasMarketplaceSignal,
      destination: hasMarketplaceSignal ? ("marketplace" as const) : ("empty" as const),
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

    const hubPrices = await this.collectHubPrices(resolved.commodityId, resolved.variantId).catch(
      (err) => {
        partialErrors.push("hubs");
        console.error(err);
        return [] as CompareHubPrice[];
      },
    );

    const [farmerProducts, ads, suppliers, productSpecials] = await Promise.all([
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
      classifiedListingServiceInstance
        .listFeed({
          page: 0,
          limit: 24,
          sort: "newest",
          search,
          cityId,
        })
        .then((r) => r.data)
        .catch(() => {
          partialErrors.push("ads");
          return [];
        }),
      businessServiceInstance
        .listPublic("PRODUCT", {
          page: 0,
          limit: 8,
          search,
          cityId,
          sort: "default",
        })
        .then((r) => r.data)
        .catch(() => {
          partialErrors.push("suppliers");
          return [];
        }),
      ownerProductServiceInstance.listSpecialSalesForLanding(8).catch(() => []),
    ]);

    const farmerOffers = dedupeOffers(
      (farmerProducts as Array<Record<string, unknown>>).map((row) =>
        mapProductOffer(row, resolved.unit),
      ),
    );
    const adOffers = dedupeOffers(
      (ads as Array<Record<string, unknown>>).map(mapAdOffer),
    );
    const supplierOffers = dedupeOffers(
      (suppliers as Array<Record<string, unknown>>).map((row) =>
        mapSupplierOffer(row, "/product-suppliers"),
      ),
    );

    const specialSales: CompareOfferSummary[] = (productSpecials as Array<Record<string, unknown>>)
      .slice(0, 6)
      .map((row) => ({
        ...mapProductOffer(row),
        isSpecialSale: true,
        title: String(row.title ?? "فروش ویژه"),
      }));

    const hubMins = hubPrices.map((h) => h.minPrice).filter((p) => p > 0);
    const hubMaxes = hubPrices.map((h) => h.maxPrice).filter((p) => p > 0);
    const hubRefs = hubPrices
      .map((h) => h.referencePrice)
      .filter((p): p is number => p != null && p > 0);
    const hasBand = hubMins.length > 0 && hubMaxes.length > 0;
    const hubMin = hasBand ? Math.min(...hubMins) : null;
    const hubMax = hasBand ? Math.max(...hubMaxes) : null;
    const avgPrice = computeHubAvgPrice(hubPrices);

    const focusedHub =
      hubPrices.find((h) => h.trackedItemId === resolved.trackedItemId) ?? hubPrices[0];
    const referencePrice =
      focusedHub?.referencePrice ??
      (hubRefs.length > 0 ? Math.round(hubRefs.reduce((a, b) => a + b, 0) / hubRefs.length) : null);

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
    const inBandSpecials =
      hasBand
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

  async getMarketplace(query: CompareSearchQuerySchemaType) {
    const q = query.q.trim();
    const partialErrors: string[] = [];

    const [products, ads, inputs, equipment, productSuppliers, productSpecials] =
      await Promise.all([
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

    const productOffers = dedupeOffers(
      (products as Array<Record<string, unknown>>).map((row) => mapProductOffer(row)),
    );
    const adOffers = dedupeOffers(
      (ads as Array<Record<string, unknown>>).map(mapAdOffer),
    );
    const inputOffers = dedupeOffers(
      (inputs as Array<Record<string, unknown>>).map((row) =>
        mapSupplierOffer(row, "/inputs-suppliers"),
      ),
    );
    const equipmentOffers = dedupeOffers(
      (equipment as Array<Record<string, unknown>>).map((row) =>
        mapSupplierOffer(row, "/equipment-suppliers"),
      ),
    );
    const productSupplierOffers = dedupeOffers(
      (productSuppliers as Array<Record<string, unknown>>).map((row) =>
        mapSupplierOffer(row, "/product-suppliers"),
      ),
    );
    const specialSales = (productSpecials as Array<Record<string, unknown>>)
      .slice(0, 8)
      .map((row) => ({ ...mapProductOffer(row), isSpecialSale: true }));

    const intent = classifyMarketplaceIntent(q);
    const priced = [...productOffers, ...adOffers].filter(isPricedOffer);
    const avgReliable = priced.length >= MIN_PRICED_FOR_AVG;
    const avgPrice = avgReliable ? meanPositive(priced.map((o) => o.price!)) : null;

    const groups = {
      products: productOffers,
      ads: adOffers,
      inputsSuppliers: inputOffers,
      equipmentSuppliers: equipmentOffers,
      productSuppliers: productSupplierOffers,
    };

    let primaryGroup: MarketplacePrimaryGroup;
    let primaryCta: { label: string; href: string };
    if (intent === "inputs") {
      primaryGroup = "inputsSuppliers";
      primaryCta = { label: "همه تأمین‌کننده‌های نهاده", href: "/inputs-suppliers" };
    } else if (intent === "equipment") {
      primaryGroup = "equipmentSuppliers";
      primaryCta = { label: "همه تأمین‌کننده‌های تجهیزات", href: "/equipment-suppliers" };
    } else {
      const generalOrder: MarketplacePrimaryGroup[] = [
        "products",
        "ads",
        "productSuppliers",
        "inputsSuppliers",
        "equipmentSuppliers",
      ];
      primaryGroup =
        generalOrder.find((key) => groups[key].length > 0) ?? "products";
      primaryCta =
        primaryGroup === "ads"
          ? { label: "همه آگهی‌ها", href: "/ads" }
          : primaryGroup === "productSuppliers"
            ? { label: "همه تأمین‌کننده‌های محصول", href: "/product-suppliers" }
            : primaryGroup === "inputsSuppliers"
              ? { label: "همه تأمین‌کننده‌های نهاده", href: "/inputs-suppliers" }
              : primaryGroup === "equipmentSuppliers"
                ? { label: "همه تأمین‌کننده‌های تجهیزات", href: "/equipment-suppliers" }
                : { label: "همه محصولات", href: "/products" };
    }

    // If intent primary is empty, fall back to first non-empty group.
    if (groups[primaryGroup].length === 0) {
      const fallbackOrder: MarketplacePrimaryGroup[] = [
        "products",
        "ads",
        "inputsSuppliers",
        "equipmentSuppliers",
        "productSuppliers",
      ];
      const hit = fallbackOrder.find((key) => groups[key].length > 0);
      if (hit) primaryGroup = hit;
    }

    const primarySuppliers =
      primaryGroup === "inputsSuppliers"
        ? inputOffers
        : primaryGroup === "equipmentSuppliers"
          ? equipmentOffers
          : primaryGroup === "productSuppliers"
            ? productSupplierOffers
            : intent === "inputs"
              ? inputOffers
              : intent === "equipment"
                ? equipmentOffers
                : [...inputOffers, ...equipmentOffers, ...productSupplierOffers];

    const { recommendations, warnings } = buildMarketplaceInsights({
      query: q,
      products: productOffers,
      ads: adOffers,
      primarySuppliers,
      allSuppliers: [...inputOffers, ...equipmentOffers, ...productSupplierOffers],
      specialSales,
      avgReliable,
      avgPrice,
    });

    const totalHits =
      productOffers.length +
      adOffers.length +
      inputOffers.length +
      equipmentOffers.length +
      productSupplierOffers.length;

    let subtitle: string;
    if (totalHits === 0) {
      subtitle = "هنوز نتیجهٔ زنده‌ای پیدا نشد؛ از مسیرهای پایین بازار را ادامه بده.";
    } else if (!avgReliable && totalHits <= 2) {
      subtitle =
        totalHits === 1
          ? "یک نتیجهٔ مرتبط پیدا شد — جزئیات را در پیشنهادها و لیست ببین."
          : "نتایج محدودی پیدا شد — برای تصمیم، همان موارد را بررسی کن.";
    } else if (intent === "inputs") {
      subtitle = "پیشنهاد خرید نهاده از تأمین‌کننده‌ها و عرضه‌های زنده بازار.";
    } else if (intent === "equipment") {
      subtitle = "پیشنهاد خرید تجهیزات از تأمین‌کننده‌ها و عرضه‌های زنده بازار.";
    } else if (avgReliable) {
      subtitle = "پیشنهاد بر اساس قیمت‌های اعلام‌شده در بازار زنده.";
    } else {
      subtitle = "چند نتیجه پیدا شد؛ قیمت میانگین وقتی داده کافی باشد نشان داده می‌شود.";
    }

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
        pricedCount: priced.length,
        productCount: productOffers.length,
        adCount: adOffers.length,
        inputsCount: inputOffers.length,
        equipmentCount: equipmentOffers.length,
        productSupplierCount: productSupplierOffers.length,
        sparseHint: !avgReliable
          ? priced.length === 0
            ? "برای این جستجو قیمت عمومی کمی هست؛ بیشتر موارد با استعلام نهایی می‌شوند."
            : priced.length === 1
              ? "فقط یک قیمت عمومی پیدا شد؛ هنوز برای میانگین کافی نیست."
              : "قیمت‌های عمومی هنوز کم‌اند؛ میانگین وقتی داده بیشتر شود فعال می‌شود."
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

  private async probeMarketplace(q: string): Promise<boolean> {
    const probes = await Promise.all([
      ownerProductServiceInstance
        .listFeed({ page: 0, limit: 1, sort: "newest", search: q })
        .then((r) => r.data.length > 0)
        .catch(() => false),
      classifiedListingServiceInstance
        .listFeed({ page: 0, limit: 1, sort: "newest", search: q })
        .then((r) => r.data.length > 0)
        .catch(() => false),
      businessServiceInstance
        .listPublic("INPUTS", { page: 0, limit: 1, search: q, sort: "default" })
        .then((r) => r.data.length > 0)
        .catch(() => false),
      businessServiceInstance
        .listPublic("EQUIPMENT", { page: 0, limit: 1, search: q, sort: "default" })
        .then((r) => r.data.length > 0)
        .catch(() => false),
      businessServiceInstance
        .listPublic("PRODUCT", { page: 0, limit: 1, search: q, sort: "default" })
        .then((r) => r.data.length > 0)
        .catch(() => false),
    ]);
    return probes.some(Boolean);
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
      .where(
        and(
          inArray(marketPriceSnapshots.hubId, hubIds),
          eq(marketPriceSnapshots.commodityId, commodityId),
        ),
      )
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const out: CompareHubPrice[] = [];
    for (const item of tracked) {
      const latest = snapshots.find(
        (s) =>
          s.hubId === item.hubId &&
          (item.variantId != null ? s.variantId === item.variantId : s.variantId == null),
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
