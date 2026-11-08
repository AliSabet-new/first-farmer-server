/**
 * Optional seller override for how long a harvest status stays on the listing.
 * Null in the database means the status default below.
 * Keep these numbers aligned with the client `product-listing-expiry` module.
 */
export const READY_TO_HARVEST_FLIP_DAYS = 2;
export const HARVEST_WINDOW_DAYS_MIN = 1;
export const HARVEST_WINDOW_DAYS_MAX = 90;

const HARVEST_WINDOW_DEFAULTS = {
  READY_TO_HARVEST: 15,
  HARVESTING: 15,
  HARVESTED: 30,
} as const;

export type HarvestWindowStatus = keyof typeof HARVEST_WINDOW_DEFAULTS;

function asHarvestWindowStatus(processStatus?: string | null): HarvestWindowStatus | null {
  if (processStatus == null) return null;
  const trimmed = String(processStatus).trim();
  if (trimmed in HARVEST_WINDOW_DEFAULTS) return trimmed as HarvestWindowStatus;
  return null;
}

export function usesHarvestWindow(processStatus?: string | null): processStatus is HarvestWindowStatus {
  return asHarvestWindowStatus(processStatus) != null;
}

export function defaultHarvestWindowDays(processStatus?: string | null): number | null {
  const status = asHarvestWindowStatus(processStatus);
  if (!status) return null;
  return HARVEST_WINDOW_DEFAULTS[status];
}

/** Empty or out of range becomes null so callers fall back to the status default. */
export function normalizeOptionalHarvestWindowDays(value?: number | null): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const rounded = Math.round(value);
  if (rounded < HARVEST_WINDOW_DAYS_MIN || rounded > HARVEST_WINDOW_DAYS_MAX) return null;
  return rounded;
}

/** Expiry length for آماده برداشت / در حال برداشت / برداشت شده. */
export function resolveHarvestWindowDays(
  processStatus?: string | null,
  customDays?: number | null,
): number | null {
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
