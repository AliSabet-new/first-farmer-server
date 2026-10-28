import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql } from "drizzle-orm";

import { marketHubs, marketHubTrackedItems, marketPriceSnapshots, priceCommodities, priceCommodityVariants } from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";

import {
  DEFAULT_LANDING_HUB_LIMIT,
  DEFAULT_LANDING_ITEMS_PER_HUB,
  MARKET_HUB_DETAIL_SELECT,
  MARKET_HUB_SELECT,
} from "@modules/market-price/market-price.constants";
import type {
  MarketPriceLandingQuerySchemaType,
  MarketPriceTrackedItemHistoryQuerySchemaType,
} from "@modules/market-price/market-price.dto";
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
  changePercent: string | null;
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

function toPositivePrice(value: string | number | null | undefined): number | null {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return numeric;
}

/** Manual signed change % from snapshot; null when unset. */
function resolveStoredChangePercent(
  value: string | number | null | undefined,
): number | null {
  if (value == null || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Number(numeric.toFixed(2)) : null;
}

const publicTrackedItemFilters = () =>
  and(
    eq(marketHubTrackedItems.isActive, true),
    eq(priceCommodities.isActive, true),
    isNull(priceCommodities.deletedAt),
    or(isNull(marketHubTrackedItems.variantId), eq(priceCommodityVariants.isActive, true)),
  );

function resolveLandingConfig(
  query: MarketPriceLandingQuerySchemaType,
  setting: LandingMarketPricesSettings,
): LandingMarketPricesSettings {
  return LandingMarketPricesSettingsSchema.parse({
    ...setting,
    itemsPerHub: query.itemsPerHub ?? setting.itemsPerHub,
    hubIds: setting.hubIds.length > 0 ? setting.hubIds : [],
  });
}

/** All snapshots for a key (rows must already be ordered by effectiveDate DESC, id DESC). */
function matchingSnapshots(rows: SnapshotRow[], key: SnapshotKey) {
  return rows.filter((row) => snapshotKey(row.hubId, row.commodityId, row.variantId) === key);
}

/**
 * One snapshot per calendar day (latest id wins). Avoids same-day duplicates
 * masking the real previous day when computing change %.
 */
function pickDistinctDaySnapshots(rows: SnapshotRow[], key: SnapshotKey, limit = 14) {
  const picked: SnapshotRow[] = [];
  const seenDates = new Set<string>();

  for (const row of matchingSnapshots(rows, key)) {
    const day = normalizeDate(row.effectiveDate);
    if (seenDates.has(day)) continue;
    seenDates.add(day);
    picked.push(row);
    if (picked.length >= limit) break;
  }

  return picked;
}

/**
 * Baseline for change %: previous distinct calendar day with a usable price,
 * otherwise the previous raw snapshot (covers same-day max edits / archives).
 */
function pickChangeBaseline(
  rows: SnapshotRow[],
  key: SnapshotKey,
): {
  current: SnapshotRow;
  previous: SnapshotRow | null;
  history: SnapshotRow[];
} | null {
  const matching = matchingSnapshots(rows, key);
  if (matching.length === 0) return null;

  const history = pickDistinctDaySnapshots(rows, key);
  const current = history[0] ?? matching[0]!;
  if (!toPositivePrice(current.maxPrice) && !toPositivePrice(current.referencePrice)) {
    return null;
  }

  const currentDay = normalizeDate(current.effectiveDate);

  for (const row of history) {
    if (normalizeDate(row.effectiveDate) === currentDay) continue;
    if (toPositivePrice(row.maxPrice) != null || toPositivePrice(row.referencePrice) != null) {
      return { current, previous: row, history };
    }
  }

  for (const row of matching) {
    if (row === current) continue;
    if (toPositivePrice(row.maxPrice) != null || toPositivePrice(row.referencePrice) != null) {
      return { current, previous: row, history };
    }
  }

  return { current, previous: null, history };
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

  async listLanding(
    query: MarketPriceLandingQuerySchemaType = {
      hubLimit: DEFAULT_LANDING_HUB_LIMIT,
      itemsPerHub: DEFAULT_LANDING_ITEMS_PER_HUB,
    },
  ) {
    const setting = await this.getLandingConfig();
    const config = resolveLandingConfig(query, setting);

    let hubs = await this.listActiveHubs();

    if (config.hubIds.length > 0) {
      const hubMap = new Map(hubs.map((hub) => [hub.id, hub]));
      hubs = config.hubIds.map((id) => hubMap.get(id)).filter((hub): hub is (typeof hubs)[number] => hub != null);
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
      .where(and(inArray(marketHubTrackedItems.hubId, hubIds), publicTrackedItemFilters()))
      .orderBy(desc(marketHubTrackedItems.isFeatured), asc(marketHubTrackedItems.displayOrder));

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
      .where(inArray(marketPriceSnapshots.hubId, hubIds))
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const hasPricedSnapshot = (hubId: number, commodityId: number, variantId: number | null) => {
      const key = snapshotKey(hubId, commodityId, variantId);
      const baseline = pickChangeBaseline(snapshots, key);
      return baseline != null && toPositivePrice(baseline.current.maxPrice) != null;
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
          const baseline = pickChangeBaseline(snapshots, key);
          const latest = baseline?.current;

          if (!latest || toPositivePrice(latest.maxPrice) == null) return null;

          const priceHistory = (baseline?.history ?? [latest]).slice(0, 2).map((entry) => ({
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
            changePercent: resolveStoredChangePercent(latest.changePercent),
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
        commodityName: priceCommodities.name,
        commodityIcon: priceCommodities.icon,
        commodityUnit: priceCommodities.unit,
        commodityParentId: priceCommodities.parentId,
        variantName: priceCommodityVariants.name,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
      .where(and(eq(marketHubTrackedItems.hubId, hubId), publicTrackedItemFilters()))
      .orderBy(asc(marketHubTrackedItems.displayOrder), asc(marketHubTrackedItems.id));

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
      const baseline = pickChangeBaseline(snapshots, key);
      const latest = baseline?.current;

      if (!latest || toPositivePrice(latest.maxPrice) == null) continue;

      if (row.commodityParentId != null) {
        parentIds.add(row.commodityParentId);
      }

      const priceHistory = (baseline?.history ?? [latest]).slice(0, 2).map((entry) => ({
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
        changePercent: resolveStoredChangePercent(latest.changePercent),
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

  /**
   * Public tracked-item history (safe fields only).
   * One point per calendar day; newest first. Does not expose admin notes/source.
   */
  async getTrackedItemPublicHistory(
    trackedItemId: number,
    query: MarketPriceTrackedItemHistoryQuerySchemaType,
  ) {
    const [item] = await this.db.instance
      .select({
        id: marketHubTrackedItems.id,
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
        isActive: marketHubTrackedItems.isActive,
        commodityName: priceCommodities.name,
        commodityUnit: priceCommodities.unit,
        commodityIcon: priceCommodities.icon,
        hubName: marketHubs.name,
        variantName: priceCommodityVariants.name,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .innerJoin(marketHubs, eq(marketHubs.id, marketHubTrackedItems.hubId))
      .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
      .where(
        and(
          eq(marketHubTrackedItems.id, trackedItemId),
          eq(marketHubTrackedItems.isActive, true),
          eq(priceCommodities.isActive, true),
          isNull(priceCommodities.deletedAt),
          eq(marketHubs.isActive, true),
          isNull(marketHubs.deletedAt),
        ),
      )
      .limit(1);

    if (!item) {
      throw new AppError("آیتم قیمت بازار یافت نشد.", 404);
    }

    const today = normalizeDate(new Date());
    const toDay = query.to && query.to <= today ? query.to : today;
    const defaultFrom = (() => {
      const d = new Date(`${toDay}T00:00:00.000Z`);
      d.setUTCDate(d.getUTCDate() - (query.days - 1));
      return normalizeDate(d);
    })();
    const fromDay = query.from && query.from <= toDay ? query.from : defaultFrom;

    const rows = await this.db.instance
      .select({
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        changePercent: marketPriceSnapshots.changePercent,
        effectiveDate: marketPriceSnapshots.effectiveDate,
      })
      .from(marketPriceSnapshots)
      .where(
        and(
          eq(marketPriceSnapshots.hubId, item.hubId),
          eq(marketPriceSnapshots.commodityId, item.commodityId),
          item.variantId != null
            ? eq(marketPriceSnapshots.variantId, item.variantId)
            : isNull(marketPriceSnapshots.variantId),
          gte(marketPriceSnapshots.effectiveDate, sql`${fromDay}`),
          lte(marketPriceSnapshots.effectiveDate, sql`${toDay}`),
        ),
      )
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const seenDates = new Set<string>();
    const points: Array<{
      observedAt: string;
      minPrice: number | null;
      maxPrice: number | null;
      referencePrice: number | null;
      price: number | null;
      changePercent: number | null;
      unit: string;
    }> = [];

    for (const row of rows) {
      const day = normalizeDate(row.effectiveDate);
      if (seenDates.has(day)) continue;
      seenDates.add(day);
      const maxPrice = toPositivePrice(row.maxPrice);
      const referencePrice = toPositivePrice(row.referencePrice);
      const minPrice = toPositivePrice(row.minPrice);
      const price = maxPrice ?? referencePrice;
      points.push({
        observedAt: day,
        minPrice,
        maxPrice,
        referencePrice,
        price,
        changePercent: resolveStoredChangePercent(row.changePercent),
        unit: item.commodityUnit,
      });
    }

    return {
      scope: {
        trackedItemId: item.id,
        hubId: item.hubId,
        hubName: item.hubName,
        commodityId: item.commodityId,
        commodityName: item.commodityName,
        commodityIcon: item.commodityIcon,
        unit: item.commodityUnit,
        variantId: item.variantId,
        variantName: item.variantName,
      },
      range: { from: fromDay, to: toDay },
      points,
      meta: {
        pointCount: points.length,
        hasGaps: points.length > 0 && points.length < query.days,
      },
    };
  }

  /** Search active tracked commodities across hubs (for compare search). */
  async searchTrackedCommodities(needle: string, limit = 12) {
    const q = needle.trim();
    if (!q) return [];

    const rows = await this.db.instance
      .select({
        trackedItemId: marketHubTrackedItems.id,
        hubId: marketHubTrackedItems.hubId,
        hubName: marketHubs.name,
        commodityId: priceCommodities.id,
        commodityName: priceCommodities.name,
        commodityIcon: priceCommodities.icon,
        unit: priceCommodities.unit,
        variantId: marketHubTrackedItems.variantId,
        variantName: priceCommodityVariants.name,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .innerJoin(marketHubs, eq(marketHubs.id, marketHubTrackedItems.hubId))
      .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
      .where(
        and(
          publicTrackedItemFilters(),
          eq(marketHubs.isActive, true),
          isNull(marketHubs.deletedAt),
          sql`LOWER(${priceCommodities.name}) LIKE ${`%${q.toLowerCase()}%`}`,
        ),
      )
      .orderBy(asc(priceCommodities.name), asc(marketHubs.sortOrder))
      .limit(limit * 3);

    // Deduplicate by commodityId+variantId (keep first hub).
    const seen = new Set<string>();
    const out: typeof rows = [];
    for (const row of rows) {
      const key = `${row.commodityId}:${row.variantId ?? 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(row);
      if (out.length >= limit) break;
    }
    return out;
  }
}

export const marketPriceServiceInstance = new MarketPriceService(dbServiceInstance);
