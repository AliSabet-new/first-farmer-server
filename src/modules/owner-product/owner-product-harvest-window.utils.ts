/**
 * Central harvest timing. Keep these numbers aligned with the client
 * `product-listing-expiry` module.
 *
 * - READY_TO_HARVEST_FLIP_DAYS: short automatic step after harvest start
 * - HARVEST_DURATION_*: seller "مدت تقریبی برداشت" (not the ready-to-ship window)
 * - READY_TO_SHIP_DISPLAY_DAYS: آماده ارسال, system setting, not asked from the seller
 */
export const READY_TO_HARVEST_FLIP_DAYS = 2;
export const HARVEST_DURATION_FALLBACK_DAYS = 15;
export const HARVEST_WINDOW_DAYS_MIN = 1;
export const HARVEST_WINDOW_DAYS_MAX = 60;
export const READY_TO_SHIP_DISPLAY_DAYS = 30;

const HARVEST_DURATION_STATUSES = ["BEFORE_HARVEST", "READY_TO_HARVEST", "HARVESTING"] as const;

export type HarvestWindowStatus = (typeof HARVEST_DURATION_STATUSES)[number];

function asHarvestWindowStatus(processStatus?: string | null): HarvestWindowStatus | null {
  if (processStatus == null) return null;
  const trimmed = String(processStatus).trim();
  if ((HARVEST_DURATION_STATUSES as readonly string[]).includes(trimmed)) {
    return trimmed as HarvestWindowStatus;
  }
  return null;
}

export function usesHarvestWindow(processStatus?: string | null): processStatus is HarvestWindowStatus {
  return asHarvestWindowStatus(processStatus) != null;
}

export function defaultHarvestWindowDays(processStatus?: string | null): number | null {
  if (String(processStatus ?? "").trim() === "HARVESTED") return READY_TO_SHIP_DISPLAY_DAYS;
  if (!asHarvestWindowStatus(processStatus)) return null;
  return HARVEST_DURATION_FALLBACK_DAYS;
}

/** Empty or out of range becomes null so callers fall back to the status default. */
export function normalizeOptionalHarvestWindowDays(value?: number | null): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded < HARVEST_WINDOW_DAYS_MIN || rounded > HARVEST_WINDOW_DAYS_MAX) return null;
  return rounded;
}

/** Duration used for expiry. آماده ارسال ignores the seller value and uses the system setting. */
export function resolveHarvestWindowDays(
  processStatus?: string | null,
  customDays?: number | null,
): number | null {
  if (String(processStatus ?? "").trim() === "HARVESTED") return READY_TO_SHIP_DISPLAY_DAYS;
  const fallback = defaultHarvestWindowDays(processStatus);
  if (fallback == null) return null;
  return normalizeOptionalHarvestWindowDays(customDays) ?? fallback;
}

/** Persist only for harvest-window statuses. Anything else clears the column. */
export function harvestWindowDaysForStorage(
  processStatus?: string | null,
  days?: number | null,
): number | null {
  if (!usesHarvestWindow(processStatus)) return null;
  return normalizeOptionalHarvestWindowDays(days);
}
