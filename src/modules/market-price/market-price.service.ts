import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";

import {
  marketHubs,
  marketHubTrackedItems,
  marketPriceSnapshots,
  priceCommodities,
  priceCommodityVariants,
} from "@/config";
import { DBService, dbServiceInstance } from "@/core";

import {
  DEFAULT_LANDING_HUB_LIMIT,
  DEFAULT_LANDING_ITEMS_PER_HUB,
  MARKET_HUB_DETAIL_SELECT,
  MARKET_HUB_SELECT,
} from "@modules/market-price/market-price.constants";
import type { MarketPriceLandingQuerySchemaType } from "@modules/market-price/market-price.dto";
import {
  type LandingMarketPricesSettings,
  LandingMarketPricesSettingsSchema,
} from "@modules/platform-settings/platform-settings.registry";
import { platformSettingsServiceInstance } from "@modules/platform-settings";

type SnapshotKey = string;

type SnapshotRow = {
  hubId: number;
  commodityId: number;
  variantId: number | null;
  minPrice: string;
  maxPrice: string;
  referencePrice: string | null;
  effectiveDate: string | Date;
};

function snapshotKey(hubId: number, commodityId: number, variantId: number | null) {
  return `${hubId}:${commodityId}:${variantId ?? 0}`;
}

/** Prefer calendar Y-M-D; MySQL DATE arrives as UTC midnight Date. */
function normalizeDate(value: string | Date) {
  if (value instanceof Date) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = String(value.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(value).slice(0, 10);
}

/** Percent change of max field price vs previous snapshot (by recency). */
function computeMaxPriceChangePercent(
  history: Array<{ maxPrice: string | number | null | undefined }>,
): number | null {
  const today = Number(history[0]?.maxPrice);
  const previous = Number(history[1]?.maxPrice);
  if (!Number.isFinite(today) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }
  return Number((((today - previous) / previous) * 100).toFixed(2));
}

function resolveLandingConfig(
  query: MarketPriceLandingQuerySchemaType,
  setting: LandingMarketPricesSettings,
): LandingMarketPricesSettings {
  return LandingMarketPricesSettingsSchema.parse({
    ...setting,
    itemsPerHub: query.itemsPerHub ?? setting.itemsPerHub,
    hubIds:
      setting.hubIds.length > 0
        ? setting.hubIds
        : [],
  });
}

/**
 * Latest snapshots for a hub/commodity/variant — by effectiveDate then id.
 * Takes consecutive versions (not only distinct calendar days) so a max-price
 * edit still yields a change % when prior rows exist.
 */
function pickRecentSnapshots(rows: SnapshotRow[], key: SnapshotKey, limit = 2) {
  const picked: SnapshotRow[] = [];

  for (const row of rows) {
    if (snapshotKey(row.hubId, row.commodityId, row.variantId) !== key) continue;
    picked.push(row);
    if (picked.length >= limit) break;
  }

  return picked;
}

export class MarketPriceService {
  constructor(private readonly db: DBService) {}

  async listActiveHubs() {
    return this.db.instance
      .select(MARKET_HUB_SELECT)
      .from(marketHubs)
      .where(and(eq(marketHubs.isActive, true), isNull(marketHubs.deletedAt)))
      .orderBy(asc(marketHubs.sortOrder), asc(marketHubs.id));
  }

  async getLandingConfig() {
    return platformSettingsServiceInstance.get("landing_market_prices");
  }

  async listLanding(query: MarketPriceLandingQuerySchemaType = {
    hubLimit: DEFAULT_LANDING_HUB_LIMIT,
    itemsPerHub: DEFAULT_LANDING_ITEMS_PER_HUB,
  }) {
    const setting = await this.getLandingConfig();
    const config = resolveLandingConfig(query, setting);

    let hubs = await this.listActiveHubs();

    if (config.hubIds.length > 0) {
      const hubMap = new Map(hubs.map((hub) => [hub.id, hub]));
      hubs = config.hubIds
        .map((id) => hubMap.get(id))
        .filter((hub): hub is (typeof hubs)[number] => hub != null);
    }
    // hubIds empty → all active hubs (settings comment). Query hubLimit is ignored unless set in config.

    if (hubs.length === 0) return { items: [], hubs: [] };

    const hubIds = hubs.map((hub) => hub.id);

    const trackedRows = await this.db.instance
      .select({
        trackedItemId: marketHubTrackedItems.id,
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
        displayOrder: marketHubTrackedItems.displayOrder,
        isFeatured: marketHubTrackedItems.isFeatured,
        commodityName: priceCommodities.name,
        commodityIcon: priceCommodities.icon,
        commodityUnit: priceCommodities.unit,
        commodityParentId: priceCommodities.parentId,
        variantName: priceCommodityVariants.name,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
      .where(
        and(
          inArray(marketHubTrackedItems.hubId, hubIds),
          eq(priceCommodities.isActive, true),
          isNull(priceCommodities.deletedAt),
        ),
      )
      .orderBy(desc(marketHubTrackedItems.isFeatured), asc(marketHubTrackedItems.displayOrder));

    const snapshots = await this.db.instance
      .select({
        hubId: marketPriceSnapshots.hubId,
        commodityId: marketPriceSnapshots.commodityId,
        variantId: marketPriceSnapshots.variantId,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        effectiveDate: marketPriceSnapshots.effectiveDate,
      })
      .from(marketPriceSnapshots)
      .where(inArray(marketPriceSnapshots.hubId, hubIds))
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const hasPricedSnapshot = (hubId: number, commodityId: number, variantId: number | null) => {
      const key = snapshotKey(hubId, commodityId, variantId);
      const history = pickRecentSnapshots(snapshots, key, 1);
      const latest = history[0];
      return Boolean(latest?.minPrice && latest?.maxPrice);
    };

    const trackedByHub = new Map<number, typeof trackedRows>();

    for (const row of trackedRows) {
      if (config.featuredOnly && !row.isFeatured) continue;
      if (config.childCommoditiesOnly && row.commodityParentId == null) continue;
      // Prefer items that already have a price so empty slots aren't wasted
      if (!hasPricedSnapshot(row.hubId, row.commodityId, row.variantId)) continue;

      const list = trackedByHub.get(row.hubId) ?? [];
      list.push(row);
      trackedByHub.set(row.hubId, list);
    }

    const hubNameById = new Map(hubs.map((hub) => [hub.id, hub.name]));
    const flatItems: Array<{
      id: string;
      trackedItemId: number;
      hubId: number;
      hubName: string;
      commodityId: number;
      commodityName: string;
      commodityIcon: string | null;
      unit: string;
      variantId: number | null;
      variantName: string | null;
      minPrice: string | null;
      maxPrice: string | null;
      referencePrice: string | null;
      effectiveDate: string | null;
      changePercent: number | null;
      priceHistory: Array<{
        minPrice: string;
        maxPrice: string;
        referencePrice: string | null;
        effectiveDate: string;
      }>;
    }> = [];

    const groupedHubs = hubs.map((hub) => {
      const items = (trackedByHub.get(hub.id) ?? [])
        .slice(0, config.itemsPerHub)
        .map((item) => {
          const key = snapshotKey(hub.id, item.commodityId, item.variantId);
          const history = pickRecentSnapshots(snapshots, key);
          const latest = history[0];

          if (!latest?.minPrice || !latest?.maxPrice) return null;

          const priceHistory = history.map((entry) => ({
            minPrice: entry.minPrice,
            maxPrice: entry.maxPrice,
            referencePrice: entry.referencePrice,
            effectiveDate: normalizeDate(entry.effectiveDate),
          }));

          const mapped = {
            id: key,
            trackedItemId: item.trackedItemId,
            hubId: hub.id,
            hubName: hubNameById.get(hub.id) ?? hub.name,
            commodityId: item.commodityId,
            commodityName: item.commodityName,
            commodityIcon: item.commodityIcon,
            unit: item.commodityUnit,
            variantId: item.variantId,
            variantName: item.variantName,
            minPrice: latest.minPrice,
            maxPrice: latest.maxPrice,
            referencePrice: latest.referencePrice,
            effectiveDate: normalizeDate(latest.effectiveDate),
            changePercent: computeMaxPriceChangePercent(priceHistory),
            priceHistory,
          };

          flatItems.push(mapped);
          return mapped;
        })
        .filter((item): item is NonNullable<typeof item> => item != null);

      return { ...hub, items };
    });

    return {
      items: flatItems.slice(0, config.maxTotalItems),
      hubs: groupedHubs,
    };
  }

  async listHubPrices(hubId: number, search?: string) {
    const [hub] = await this.db.instance
      .select(MARKET_HUB_DETAIL_SELECT)
      .from(marketHubs)
      .where(and(eq(marketHubs.id, hubId), eq(marketHubs.isActive, true), isNull(marketHubs.deletedAt)))
      .limit(1);

    if (!hub) return null;

    const trackedRows = await this.db.instance
      .select({
        trackedItemId: marketHubTrackedItems.id,
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
        displayOrder: marketHubTrackedItems.displayOrder,
        commodityName: priceCommodities.name,
        commodityIcon: priceCommodities.icon,
        commodityUnit: priceCommodities.unit,
        commodityParentId: priceCommodities.parentId,
        variantName: priceCommodityVariants.name,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
      .where(
        and(
          eq(marketHubTrackedItems.hubId, hubId),
          eq(priceCommodities.isActive, true),
          isNull(priceCommodities.deletedAt),
        ),
      )
      .orderBy(desc(marketHubTrackedItems.isFeatured), asc(marketHubTrackedItems.displayOrder));

    const snapshots = await this.db.instance
      .select({
        hubId: marketPriceSnapshots.hubId,
        commodityId: marketPriceSnapshots.commodityId,
        variantId: marketPriceSnapshots.variantId,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        effectiveDate: marketPriceSnapshots.effectiveDate,
      })
      .from(marketPriceSnapshots)
      .where(eq(marketPriceSnapshots.hubId, hubId))
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const normalizedSearch = search?.trim().toLowerCase() ?? "";
    const parentIds = new Set<number>();
    const items: Array<{
      id: string;
      trackedItemId: number;
      hubId: number;
      commodityId: number;
      commodityName: string;
      commodityIcon: string | null;
      parentCommodityId: number | null;
      unit: string;
      variantId: number | null;
      variantName: string | null;
      minPrice: string;
      maxPrice: string;
      referencePrice: string | null;
      effectiveDate: string;
      changePercent: number | null;
      priceHistory: Array<{
        minPrice: string;
        maxPrice: string;
        referencePrice: string | null;
        effectiveDate: string;
      }>;
    }> = [];

    for (const row of trackedRows) {
      if (normalizedSearch && !row.commodityName.toLowerCase().includes(normalizedSearch)) continue;

      const key = snapshotKey(hubId, row.commodityId, row.variantId);
      const history = pickRecentSnapshots(snapshots, key);
      const latest = history[0];

      if (!latest?.minPrice || !latest?.maxPrice) continue;

      if (row.commodityParentId != null) {
        parentIds.add(row.commodityParentId);
      }

      const priceHistory = history.map((entry) => ({
        minPrice: entry.minPrice,
        maxPrice: entry.maxPrice,
        referencePrice: entry.referencePrice,
        effectiveDate: normalizeDate(entry.effectiveDate),
      }));

      items.push({
        id: key,
        trackedItemId: row.trackedItemId,
        hubId,
        commodityId: row.commodityId,
        commodityName: row.commodityName,
        commodityIcon: row.commodityIcon,
        parentCommodityId: row.commodityParentId,
        unit: row.commodityUnit,
        variantId: row.variantId,
        variantName: row.variantName,
        minPrice: latest.minPrice,
        maxPrice: latest.maxPrice,
        referencePrice: latest.referencePrice,
        effectiveDate: normalizeDate(latest.effectiveDate),
        changePercent: computeMaxPriceChangePercent(priceHistory),
        priceHistory,
      });
    }

    const categories =
      parentIds.size === 0
        ? []
        : await this.db.instance
            .select({
              id: priceCommodities.id,
              name: priceCommodities.name,
            })
            .from(priceCommodities)
            .where(
              and(
                inArray(priceCommodities.id, [...parentIds]),
                eq(priceCommodities.isActive, true),
                isNull(priceCommodities.deletedAt),
              ),
            )
            .orderBy(asc(priceCommodities.sortOrder), asc(priceCommodities.id));

    return {
      hub: {
        ...hub,
        publishDeadline: hub.publishDeadline ? hub.publishDeadline.toISOString() : null,
      },
      categories,
      items,
    };
  }
}

export const marketPriceServiceInstance = new MarketPriceService(dbServiceInstance);
