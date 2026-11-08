import { and, eq, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";

import { ownerProductRegistrations } from "@/config";
import { DBService, dbServiceInstance } from "@/core";
import { READY_TO_HARVEST_FLIP_DAYS } from "@modules/owner-product/owner-product-harvest-window.utils";

/**
 * Persist Aval-style harvest status transitions once per day.
 * Display always reads stored `processStatus` — no per-request compute.
 *
 * Rules:
 * - READY_TO_HARVEST older than READY_TO_HARVEST_FLIP_DAYS (published/created) → HARVESTING
 * - BEFORE_HARVEST / READY_TO_HARVEST / PRE_SALE / null with harvestedAt <= today → HARVESTING
 * - Never touch HARVESTED; leave already-HARVESTING alone
 */
export class OwnerProductProcessStatusCron {
  constructor(private readonly db: DBService) {}

  async advanceDueStatuses() {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const readyAged = await this.db.instance
      .update(ownerProductRegistrations)
      .set({ processStatus: "HARVESTING" })
      .where(
        and(
          eq(ownerProductRegistrations.processStatus, "READY_TO_HARVEST"),
          isNull(ownerProductRegistrations.deletedAt),
          sql`DATE(COALESCE(${ownerProductRegistrations.publishedAt}, ${ownerProductRegistrations.createdAt})) <= DATE_SUB(CURDATE(), INTERVAL ${sql.raw(String(READY_TO_HARVEST_FLIP_DAYS))} DAY)`,
        ),
      );

    const harvestDateReached = await this.db.instance
      .update(ownerProductRegistrations)
      .set({ processStatus: "HARVESTING" })
      .where(
        and(
          isNull(ownerProductRegistrations.deletedAt),
          isNotNull(ownerProductRegistrations.harvestedAt),
          lte(ownerProductRegistrations.harvestedAt, todayStart),
          or(
            isNull(ownerProductRegistrations.processStatus),
            inArray(ownerProductRegistrations.processStatus, [
              "BEFORE_HARVEST",
              "READY_TO_HARVEST",
              "PRE_SALE",
            ]),
          ),
        ),
      );

    return {
      readyAged: Number((readyAged as { rowsAffected?: number }).rowsAffected ?? 0),
      harvestDateReached: Number((harvestDateReached as { rowsAffected?: number }).rowsAffected ?? 0),
    };
  }
}

export const ownerProductProcessStatusCronInstance = new OwnerProductProcessStatusCron(dbServiceInstance);

/** Daily interval + short first run after boot (same style as video orphan sweep). */
export function startOwnerProductProcessStatusCron() {
  const dayMs = 24 * 60 * 60 * 1000;
  const run = () =>
    void ownerProductProcessStatusCronInstance
      .advanceDueStatuses()
      .then((result) => {
        const total = result.readyAged + result.harvestDateReached;
        if (total > 0) {
          console.log(
            `✓ Process status cron: ready→harvesting ${result.readyAged}, date-reached ${result.harvestDateReached}`,
          );
        }
      })
      .catch((error) => {
        console.error("✗ Process status cron failed:", error);
      });

  setTimeout(run, 90_000);
  setInterval(run, dayMs);
}
