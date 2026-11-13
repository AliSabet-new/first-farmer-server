import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { ownerProductRegistrations } from "@/config";
import { DBService, dbServiceInstance } from "@/core";
import { READY_TO_HARVEST_FLIP_DAYS } from "@modules/owner-product/owner-product-harvest-window.utils";

const liveRow = and(
  isNull(ownerProductRegistrations.deletedAt),
  eq(ownerProductRegistrations.status, "ACTIVE"),
);

const daysAgo = (days: number) =>
  sql`DATE_SUB(CURDATE(), INTERVAL ${sql.raw(String(days))} DAY)`;

/**
 * Persist harvest transitions once per day. Idempotent: each update only
 * matches the status it leaves, so a second run does not move the row again.
 *
 * - قبل از برداشت whose start date has arrived, still inside the ready window → آماده برداشت
 * - قبل از برداشت past that window → در حال برداشت
 * - آماده برداشت past its window (start date, or publish date when chosen directly) → در حال برداشت
 * Inactive, deleted, پیش‌فروش, and آماده ارسال rows are left alone.
 */
export class OwnerProductProcessStatusCron {
  constructor(private readonly db: DBService) {}

  async advanceDueStatuses() {
    const enteredReady = await this.db.instance
      .update(ownerProductRegistrations)
      .set({ processStatus: "READY_TO_HARVEST" })
      .where(
        and(
          liveRow,
          eq(ownerProductRegistrations.processStatus, "BEFORE_HARVEST"),
          isNotNull(ownerProductRegistrations.harvestedAt),
          sql`DATE(${ownerProductRegistrations.harvestedAt}) <= CURDATE()`,
          sql`DATE(${ownerProductRegistrations.harvestedAt}) > ${daysAgo(READY_TO_HARVEST_FLIP_DAYS)}`,
        ),
      );

    const beforePastReady = await this.db.instance
      .update(ownerProductRegistrations)
      .set({ processStatus: "HARVESTING" })
      .where(
        and(
          liveRow,
          eq(ownerProductRegistrations.processStatus, "BEFORE_HARVEST"),
          isNotNull(ownerProductRegistrations.harvestedAt),
          sql`DATE(${ownerProductRegistrations.harvestedAt}) <= ${daysAgo(READY_TO_HARVEST_FLIP_DAYS)}`,
        ),
      );

    const readyAged = await this.db.instance
      .update(ownerProductRegistrations)
      .set({ processStatus: "HARVESTING" })
      .where(
        and(
          liveRow,
          eq(ownerProductRegistrations.processStatus, "READY_TO_HARVEST"),
          sql`(
            (${ownerProductRegistrations.harvestedAt} IS NOT NULL AND DATE(${ownerProductRegistrations.harvestedAt}) <= ${daysAgo(READY_TO_HARVEST_FLIP_DAYS)})
            OR
            (${ownerProductRegistrations.harvestedAt} IS NULL AND DATE(COALESCE(${ownerProductRegistrations.publishedAt}, ${ownerProductRegistrations.createdAt})) <= ${daysAgo(READY_TO_HARVEST_FLIP_DAYS)})
          )`,
        ),
      );

    const affected = (result: unknown) =>
      Number((result as { rowsAffected?: number }).rowsAffected ?? 0);

    return {
      enteredReady: affected(enteredReady),
      beforePastReady: affected(beforePastReady),
      readyAged: affected(readyAged),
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
        const total = result.enteredReady + result.beforePastReady + result.readyAged;
        if (total > 0) {
          console.log(
            `✓ Process status cron: before→ready ${result.enteredReady}, before→harvesting ${result.beforePastReady}, ready→harvesting ${result.readyAged}`,
          );
        }
      })
      .catch((error) => {
        console.error("✗ Process status cron failed:", error);
      });

  setTimeout(run, 90_000);
  setInterval(run, dayMs);
}
