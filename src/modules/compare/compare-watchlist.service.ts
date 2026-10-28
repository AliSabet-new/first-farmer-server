import { and, desc, eq, isNull } from "drizzle-orm";

import {
  marketHubTrackedItems,
  marketPriceSnapshots,
  marketPulseWatchlist,
  priceCommodities,
} from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";

import type {
  CompareWatchlistAddSchemaType,
  CompareWatchlistPatchSchemaType,
} from "@modules/compare/compare-watchlist.dto";

function toPrice(value: string | number | null | undefined): number | null {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return numeric;
}

export class CompareWatchlistService {
  constructor(private readonly db: DBService) {}

  async list(userId: number) {
    const rows = await this.db.instance
      .select({
        id: marketPulseWatchlist.id,
        trackedItemId: marketPulseWatchlist.trackedItemId,
        commodityId: marketPulseWatchlist.commodityId,
        name: marketPulseWatchlist.name,
        unit: marketPulseWatchlist.unit,
        notifyEnabled: marketPulseWatchlist.notifyEnabled,
        baselinePrice: marketPulseWatchlist.baselinePrice,
        lastNotifiedDate: marketPulseWatchlist.lastNotifiedDate,
        createdAt: marketPulseWatchlist.createdAt,
      })
      .from(marketPulseWatchlist)
      .where(eq(marketPulseWatchlist.userId, userId))
      .orderBy(desc(marketPulseWatchlist.createdAt));

    return rows.map((row) => ({
      ...row,
      baselinePrice: toPrice(row.baselinePrice),
      href: `/compare/${row.trackedItemId}`,
    }));
  }

  async add(userId: number, body: CompareWatchlistAddSchemaType) {
    const [item] = await this.db.instance
      .select({
        id: marketHubTrackedItems.id,
        commodityId: marketHubTrackedItems.commodityId,
        hubId: marketHubTrackedItems.hubId,
        variantId: marketHubTrackedItems.variantId,
        name: priceCommodities.name,
        unit: priceCommodities.unit,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .where(
        and(
          eq(marketHubTrackedItems.id, body.trackedItemId),
          eq(marketHubTrackedItems.isActive, true),
          eq(priceCommodities.isActive, true),
          isNull(priceCommodities.deletedAt),
        ),
      )
      .limit(1);

    if (!item) {
      throw new AppError("کالای رصدشده یافت نشد.", 404);
    }

    const [latest] = await this.db.instance
      .select({
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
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
        ),
      )
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id))
      .limit(1);

    const baseline =
      toPrice(latest?.referencePrice) ?? toPrice(latest?.maxPrice) ?? null;

    const existing = await this.db.instance
      .select({ id: marketPulseWatchlist.id })
      .from(marketPulseWatchlist)
      .where(
        and(
          eq(marketPulseWatchlist.userId, userId),
          eq(marketPulseWatchlist.trackedItemId, body.trackedItemId),
        ),
      )
      .limit(1);

    if (existing[0]) {
      await this.db.instance
        .update(marketPulseWatchlist)
        .set({
          name: body.name.trim() || item.name,
          unit: body.unit ?? item.unit,
          notifyEnabled: body.notifyEnabled ?? true,
          baselinePrice: baseline != null ? String(baseline) : null,
        })
        .where(eq(marketPulseWatchlist.id, existing[0].id));
    } else {
      const countRows = await this.db.instance
        .select({ id: marketPulseWatchlist.id })
        .from(marketPulseWatchlist)
        .where(eq(marketPulseWatchlist.userId, userId));
      if (countRows.length >= 50) {
        throw new AppError("حداکثر ۵۰ مورد در فهرست رصد مجاز است.", 400);
      }

      await this.db.instance.insert(marketPulseWatchlist).values({
        userId,
        trackedItemId: body.trackedItemId,
        commodityId: item.commodityId,
        name: body.name.trim() || item.name,
        unit: body.unit ?? item.unit,
        notifyEnabled: body.notifyEnabled ?? true,
        baselinePrice: baseline != null ? String(baseline) : null,
      });
    }

    return this.list(userId);
  }

  async remove(userId: number, trackedItemId: number) {
    await this.db.instance
      .delete(marketPulseWatchlist)
      .where(
        and(
          eq(marketPulseWatchlist.userId, userId),
          eq(marketPulseWatchlist.trackedItemId, trackedItemId),
        ),
      );
    return this.list(userId);
  }

  async patchNotify(
    userId: number,
    trackedItemId: number,
    body: CompareWatchlistPatchSchemaType,
  ) {
    const result = await this.db.instance
      .update(marketPulseWatchlist)
      .set({ notifyEnabled: body.notifyEnabled })
      .where(
        and(
          eq(marketPulseWatchlist.userId, userId),
          eq(marketPulseWatchlist.trackedItemId, trackedItemId),
        ),
      );

    if (!Number((result as { rowsAffected?: number }).rowsAffected ?? 0)) {
      throw new AppError("مورد رصد یافت نشد.", 404);
    }

    return this.list(userId);
  }
}

export const compareWatchlistServiceInstance = new CompareWatchlistService(dbServiceInstance);
