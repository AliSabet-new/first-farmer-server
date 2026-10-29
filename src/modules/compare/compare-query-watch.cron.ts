import { and, eq } from "drizzle-orm";

import { marketPulseQueryWatchlist } from "@/config";
import { DBService, dbServiceInstance } from "@/core";
import { classifiedListingServiceInstance } from "@modules/classified-listing";
import { ownerProductServiceInstance } from "@modules/owner-product";
import { businessServiceInstance } from "@modules/business";
import { notificationServiceInstance } from "@modules/notification/notification.service";

const LANE_HREF: Record<string, string> = {
  products: "/products",
  ads: "/ads",
  inputsSuppliers: "/inputs-suppliers",
  equipmentSuppliers: "/equipment-suppliers",
  productSuppliers: "/product-suppliers",
};

const LANE_LABEL: Record<string, string> = {
  products: "محصولات",
  ads: "آگهی‌ها",
  inputsSuppliers: "تأمین‌کننده‌های نهاده",
  equipmentSuppliers: "تأمین‌کننده‌های تجهیزات",
  productSuppliers: "تأمین‌کننده‌های محصول",
};

function hrefFor(query: string, lane: string) {
  const base = LANE_HREF[lane] ?? "/products";
  return `${base}?search=${encodeURIComponent(query)}&from=compare`;
}

function toTime(value: Date | string | null | undefined): number {
  if (!value) return 0;
  const t = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(t) ? t : 0;
}

export class CompareQueryWatchCron {
  constructor(private readonly db: DBService) {}

  async processDueAlerts() {
    const watches = await this.db.instance
      .select({
        id: marketPulseQueryWatchlist.id,
        userId: marketPulseQueryWatchlist.userId,
        query: marketPulseQueryWatchlist.query,
        lane: marketPulseQueryWatchlist.lane,
        lastNotifiedAt: marketPulseQueryWatchlist.lastNotifiedAt,
        createdAt: marketPulseQueryWatchlist.createdAt,
      })
      .from(marketPulseQueryWatchlist)
      .where(eq(marketPulseQueryWatchlist.notifyEnabled, true))
      .limit(300);

    let sent = 0;
    const now = new Date();

    for (const watch of watches) {
      const sinceMs = Math.max(
        toTime(watch.lastNotifiedAt),
        toTime(watch.createdAt),
      );
      const match = await this.findFreshMatch(watch.query, watch.lane, sinceMs);
      if (!match) continue;

      const laneLabel = LANE_LABEL[watch.lane] ?? "بازار";
      await notificationServiceInstance.createForUser(watch.userId, {
        type: "SYSTEM",
        title: `آگهی تازه برای «${watch.query}»`,
        message: `مورد جدیدی در ${laneLabel} با جستجوی «${watch.query}» پیدا شد: ${match.title}.`,
        actionUrl: hrefFor(watch.query, watch.lane),
        metadata: {
          kind: "market_query_watch_alert",
          query: watch.query,
          lane: watch.lane,
          matchId: match.id,
        },
        webPush: true,
      });

      await this.db.instance
        .update(marketPulseQueryWatchlist)
        .set({ lastNotifiedAt: now })
        .where(
          and(
            eq(marketPulseQueryWatchlist.id, watch.id),
            eq(marketPulseQueryWatchlist.userId, watch.userId),
          ),
        );

      sent += 1;
    }

    return { checked: watches.length, sent };
  }

  private async findFreshMatch(
    query: string,
    lane: string,
    sinceMs: number,
  ): Promise<{ id: number; title: string } | null> {
    const q = query.trim();
    if (!q) return null;

    try {
      if (lane === "products") {
        const rows = await ownerProductServiceInstance
          .listFeed({ page: 0, limit: 6, sort: "newest", search: q })
          .then((r) => r.data as Array<Record<string, unknown>>)
          .catch(() => []);
        for (const row of rows) {
          const published = toTime((row.publishedAt as string | Date | null) ?? null);
          if (published > sinceMs) {
            return { id: Number(row.id), title: String(row.title ?? "محصول") };
          }
        }
        return null;
      }

      if (lane === "ads") {
        const rows = await classifiedListingServiceInstance
          .listFeed({ page: 0, limit: 6, sort: "newest", search: q })
          .then((r) => r.data as Array<Record<string, unknown>>)
          .catch(() => []);
        for (const row of rows) {
          const published = toTime((row.publishedAt as string | Date | null) ?? null);
          if (published > sinceMs) {
            return { id: Number(row.id), title: String(row.title ?? "آگهی") };
          }
        }
        return null;
      }

      const kind =
        lane === "inputsSuppliers"
          ? ("INPUTS" as const)
          : lane === "equipmentSuppliers"
            ? ("EQUIPMENT" as const)
            : ("PRODUCT" as const);
      const rows = await businessServiceInstance
        .listPublic(kind, { page: 0, limit: 6, search: q, sort: "newest" })
        .then((r) => r.data as Array<Record<string, unknown>>)
        .catch(() => []);
      for (const row of rows) {
        const published = toTime((row.publishedAt as string | Date | null) ?? null);
        if (published > sinceMs) {
          return { id: Number(row.id), title: String(row.name ?? "تأمین‌کننده") };
        }
      }
      return null;
    } catch {
      return null;
    }
  }
}

export const compareQueryWatchCronInstance = new CompareQueryWatchCron(dbServiceInstance);

/** Every few hours; complements hub price alerts. */
export function startCompareQueryWatchCron() {
  const intervalMs = 3 * 60 * 60 * 1000;
  const run = () =>
    void compareQueryWatchCronInstance
      .processDueAlerts()
      .then((result) => {
        if (result.sent > 0) {
          console.log(
            `✓ Market query-watch alerts: checked ${result.checked}, sent ${result.sent}`,
          );
        }
      })
      .catch((error) => {
        console.error("✗ Market query-watch alerts cron failed:", error);
      });

  setTimeout(run, 180_000);
  setInterval(run, intervalMs);
}
