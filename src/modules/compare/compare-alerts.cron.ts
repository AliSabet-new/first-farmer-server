import { and, desc, eq, isNull, sql } from "drizzle-orm";

import {
  marketHubTrackedItems,
  marketPriceSnapshots,
  marketPulseWatchlist,
} from "@/config";
import { DBService, dbServiceInstance } from "@/core";
import { notificationServiceInstance } from "@modules/notification/notification.service";

const MIN_CHANGE_PERCENT = 3;
/** Only alert when snapshot is from today or yesterday (fresh enough). */
const MAX_AGE_DAYS = 1;

function toPrice(value: string | number | null | undefined): number | null {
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

export class CompareAlertsCron {
  constructor(private readonly db: DBService) {}

  async processDueAlerts() {
    const watches = await this.db.instance
      .select({
        id: marketPulseWatchlist.id,
        userId: marketPulseWatchlist.userId,
        trackedItemId: marketPulseWatchlist.trackedItemId,
        name: marketPulseWatchlist.name,
        unit: marketPulseWatchlist.unit,
        baselinePrice: marketPulseWatchlist.baselinePrice,
        lastNotifiedDate: marketPulseWatchlist.lastNotifiedDate,
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
      })
      .from(marketPulseWatchlist)
      .innerJoin(
        marketHubTrackedItems,
        eq(marketHubTrackedItems.id, marketPulseWatchlist.trackedItemId),
      )
      .where(
        and(
          eq(marketPulseWatchlist.notifyEnabled, true),
          eq(marketHubTrackedItems.isActive, true),
        ),
      )
      .limit(500);

    let sent = 0;
    const today = normalizeDate(new Date());

    for (const watch of watches) {
      const [snap] = await this.db.instance
        .select({
          maxPrice: marketPriceSnapshots.maxPrice,
          referencePrice: marketPriceSnapshots.referencePrice,
          changePercent: marketPriceSnapshots.changePercent,
          effectiveDate: marketPriceSnapshots.effectiveDate,
        })
        .from(marketPriceSnapshots)
        .where(
          and(
            eq(marketPriceSnapshots.hubId, watch.hubId),
            eq(marketPriceSnapshots.commodityId, watch.commodityId),
            watch.variantId != null
              ? eq(marketPriceSnapshots.variantId, watch.variantId)
              : isNull(marketPriceSnapshots.variantId),
            sql`DATEDIFF(${today}, ${marketPriceSnapshots.effectiveDate}) <= ${MAX_AGE_DAYS}`,
          ),
        )
        .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id))
        .limit(1);

      if (!snap) continue;

      const observedAt = normalizeDate(snap.effectiveDate);
      const lastNotified = watch.lastNotifiedDate
        ? normalizeDate(watch.lastNotifiedDate)
        : null;
      if (lastNotified === observedAt) continue;

      const current =
        toPrice(snap.referencePrice) ?? toPrice(snap.maxPrice);
      if (current == null) continue;

      const baseline = toPrice(watch.baselinePrice);
      let changePercent =
        snap.changePercent != null ? Number(snap.changePercent) : null;
      if (
        (changePercent == null || !Number.isFinite(changePercent)) &&
        baseline != null &&
        baseline > 0
      ) {
        changePercent = ((current - baseline) / baseline) * 100;
      }

      if (changePercent == null || Math.abs(changePercent) < MIN_CHANGE_PERCENT) {
        continue;
      }

      const direction = changePercent > 0 ? "افزایش" : "کاهش";
      const absPct = Math.abs(changePercent).toFixed(1);
      const unitLabel = watch.unit ? ` / ${watch.unit}` : "";
      const baselineLabel =
        baseline != null
          ? `مبنای رصد: ${Math.round(baseline).toLocaleString("fa-IR")} تومان${unitLabel}`
          : "مبنای رصد: اولین قیمت ثبت‌شده پس از افزودن به فهرست";

      await notificationServiceInstance.createForUser(watch.userId, {
        type: "SYSTEM",
        title: `هشدار قیمت ${watch.name}`,
        message: `${direction} حدود ${absPct}٪ نسبت به مبنا — قیمت فعلی حدود ${Math.round(current).toLocaleString("fa-IR")} تومان${unitLabel}. ${baselineLabel}. منبع: میدان (به‌روز ${observedAt}).`,
        actionUrl: `/compare/${watch.trackedItemId}`,
        metadata: {
          kind: "market_price_alert",
          trackedItemId: watch.trackedItemId,
          observedAt,
          changePercent,
          currentPrice: current,
          baselinePrice: baseline,
        },
        webPush: true,
      });

      await this.db.instance
        .update(marketPulseWatchlist)
        .set({
          lastNotifiedDate: new Date(`${observedAt}T00:00:00.000Z`),
          baselinePrice: String(current),
        })
        .where(eq(marketPulseWatchlist.id, watch.id));

      sent += 1;
    }

    return { checked: watches.length, sent };
  }
}

export const compareAlertsCronInstance = new CompareAlertsCron(dbServiceInstance);

/** Run a few times per day; alerts only fire on fresh snapshots. */
export function startCompareAlertsCron() {
  const intervalMs = 6 * 60 * 60 * 1000;
  const run = () =>
    void compareAlertsCronInstance
      .processDueAlerts()
      .then((result) => {
        if (result.sent > 0) {
          console.log(
            `✓ Market pulse alerts: checked ${result.checked}, sent ${result.sent}`,
          );
        }
      })
      .catch((error) => {
        console.error("✗ Market pulse alerts cron failed:", error);
      });

  setTimeout(run, 120_000);
  setInterval(run, intervalMs);
}
