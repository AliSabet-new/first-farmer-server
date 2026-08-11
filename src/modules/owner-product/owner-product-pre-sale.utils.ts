export const PRE_SALE_DAYS_DEFAULT = 15;
export const PRE_SALE_DAYS_MIN = 15;
export const PRE_SALE_DAYS_MAX = 30;

export function normalizePreSaleDays(
  value: number | null | undefined,
): number {
  if (value == null || !Number.isFinite(value)) return PRE_SALE_DAYS_DEFAULT;
  const rounded = Math.round(value);
  return Math.min(PRE_SALE_DAYS_MAX, Math.max(PRE_SALE_DAYS_MIN, rounded));
}

export function preSaleDaysForStorage(
  processStatus?: string | null,
  preSaleDays?: number | null,
): number | null {
  if (processStatus !== "PRE_SALE") return null;
  return normalizePreSaleDays(preSaleDays);
}
