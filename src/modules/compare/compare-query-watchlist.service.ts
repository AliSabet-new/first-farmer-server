import { and, desc, eq } from "drizzle-orm";

import { marketPulseQueryWatchlist } from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";

import type {
  CompareQueryWatchlistAddSchemaType,
  CompareQueryWatchlistPatchSchemaType,
} from "@modules/compare/compare-query-watchlist.dto";

const LANE_HREF: Record<string, string> = {
  products: "/products",
  ads: "/ads",
  inputsSuppliers: "/inputs-suppliers",
  equipmentSuppliers: "/equipment-suppliers",
  productSuppliers: "/product-suppliers",
};

function hrefFor(query: string, lane: string) {
  const base = LANE_HREF[lane] ?? "/products";
  return `${base}?search=${encodeURIComponent(query)}&from=compare`;
}

export class CompareQueryWatchlistService {
  constructor(private readonly db: DBService) {}

  async list(userId: number) {
    const rows = await this.db.instance
      .select({
        id: marketPulseQueryWatchlist.id,
        query: marketPulseQueryWatchlist.query,
        lane: marketPulseQueryWatchlist.lane,
        notifyEnabled: marketPulseQueryWatchlist.notifyEnabled,
        lastNotifiedAt: marketPulseQueryWatchlist.lastNotifiedAt,
        createdAt: marketPulseQueryWatchlist.createdAt,
      })
      .from(marketPulseQueryWatchlist)
      .where(eq(marketPulseQueryWatchlist.userId, userId))
      .orderBy(desc(marketPulseQueryWatchlist.createdAt));

    return rows.map((row) => ({
      ...row,
      href: hrefFor(row.query, row.lane),
    }));
  }

  async add(userId: number, body: CompareQueryWatchlistAddSchemaType) {
    const query = body.query.trim();
    const lane = body.lane;

    const existing = await this.db.instance
      .select({ id: marketPulseQueryWatchlist.id })
      .from(marketPulseQueryWatchlist)
      .where(
        and(
          eq(marketPulseQueryWatchlist.userId, userId),
          eq(marketPulseQueryWatchlist.query, query),
          eq(marketPulseQueryWatchlist.lane, lane),
        ),
      )
      .limit(1);

    if (existing[0]) {
      await this.db.instance
        .update(marketPulseQueryWatchlist)
        .set({ notifyEnabled: body.notifyEnabled ?? true })
        .where(eq(marketPulseQueryWatchlist.id, existing[0].id));
    } else {
      const countRows = await this.db.instance
        .select({ id: marketPulseQueryWatchlist.id })
        .from(marketPulseQueryWatchlist)
        .where(eq(marketPulseQueryWatchlist.userId, userId));
      if (countRows.length >= 50) {
        throw new AppError("حداکثر ۵۰ مورد در فهرست رصد مجاز است.", 400);
      }

      await this.db.instance.insert(marketPulseQueryWatchlist).values({
        userId,
        query,
        lane,
        notifyEnabled: body.notifyEnabled ?? true,
      });
    }

    return this.list(userId);
  }

  async remove(userId: number, id: number) {
    await this.db.instance
      .delete(marketPulseQueryWatchlist)
      .where(
        and(eq(marketPulseQueryWatchlist.userId, userId), eq(marketPulseQueryWatchlist.id, id)),
      );
    return this.list(userId);
  }

  async patchNotify(userId: number, id: number, body: CompareQueryWatchlistPatchSchemaType) {
    const result = await this.db.instance
      .update(marketPulseQueryWatchlist)
      .set({ notifyEnabled: body.notifyEnabled })
      .where(
        and(eq(marketPulseQueryWatchlist.userId, userId), eq(marketPulseQueryWatchlist.id, id)),
      );

    if (!Number((result as { rowsAffected?: number }).rowsAffected ?? 0)) {
      throw new AppError("مورد رصد یافت نشد.", 404);
    }

    return this.list(userId);
  }
}

export const compareQueryWatchlistServiceInstance = new CompareQueryWatchlistService(
  dbServiceInstance,
);
