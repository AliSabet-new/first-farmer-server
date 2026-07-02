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
  MARKET_HUB_SELECT,
} from "@modules/market-price/market-price.constants";
import type { MarketPriceLandingQuerySchemaType } from "@modules/market-price/market-price.dto";

type SnapshotKey = string;

function snapshotKey(hubId: number, commodityId: number, variantId: number | null) {
  return `${hubId}:${commodityId}:${variantId ?? 0}`;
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

  async listLanding(query: MarketPriceLandingQuerySchemaType = {
    hubLimit: DEFAULT_LANDING_HUB_LIMIT,
    itemsPerHub: DEFAULT_LANDING_ITEMS_PER_HUB,
  }) {
    const hubs = (await this.listActiveHubs()).slice(0, query.hubLimit);
    if (hubs.length === 0) return { hubs: [] };

    const hubIds = hubs.map((hub) => hub.id);

    const trackedRows = await this.db.instance
      .select({
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
        displayOrder: marketHubTrackedItems.displayOrder,
        isFeatured: marketHubTrackedItems.isFeatured,
        commodityName: priceCommodities.name,
        commodityUnit: priceCommodities.unit,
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

    const latestSnapshots = new Map<SnapshotKey, (typeof snapshots)[number]>();
    for (const row of snapshots) {
      const key = snapshotKey(row.hubId, row.commodityId, row.variantId);
      if (!latestSnapshots.has(key)) latestSnapshots.set(key, row);
    }

    const trackedByHub = new Map<number, typeof trackedRows>();
    for (const row of trackedRows) {
      const list = trackedByHub.get(row.hubId) ?? [];
      list.push(row);
      trackedByHub.set(row.hubId, list);
    }

    return {
      hubs: hubs.map((hub) => {
        const items = (trackedByHub.get(hub.id) ?? [])
          .slice(0, query.itemsPerHub)
          .map((item) => {
            const snap = latestSnapshots.get(snapshotKey(hub.id, item.commodityId, item.variantId));
            return {
              commodityId: item.commodityId,
              commodityName: item.commodityName,
              unit: item.commodityUnit,
              variantId: item.variantId,
              variantName: item.variantName,
              minPrice: snap?.minPrice ?? null,
              maxPrice: snap?.maxPrice ?? null,
              referencePrice: snap?.referencePrice ?? null,
              effectiveDate: snap?.effectiveDate ?? null,
            };
          })
          .filter((item) => item.minPrice != null && item.maxPrice != null);

        return { ...hub, items };
      }),
    };
  }
}

export const marketPriceServiceInstance = new MarketPriceService(dbServiceInstance);
