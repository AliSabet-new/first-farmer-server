import { OWNER_PRODUCT_PROCESS_STATUSES } from "@/config/schema/enums";

import {
  HARVEST_DURATION_FALLBACK_DAYS,
  READY_TO_HARVEST_FLIP_DAYS,
  READY_TO_SHIP_DISPLAY_DAYS,
  resolveHarvestWindowDays,
} from "@modules/owner-product/owner-product-harvest-window.utils";
import { normalizePreSaleDays } from "@modules/owner-product/owner-product-pre-sale.utils";

export type OwnerProductProcessStatus = (typeof OWNER_PRODUCT_PROCESS_STATUSES)[number];

export type OwnerProductListingDates = {
  processStatus?: string | null;
  harvestedAt?: string | Date | null;
  publishedAt?: string | Date | null;
  createdAt?: string | Date | null;
  preSaleDays?: number | null;
  /** Null uses the status default (15 or 30). Does not change the 2-day ready flip. */
  harvestWindowDays?: number | null;
};

function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function parseDateOnly(value: string | Date | null | undefined): Date | null {
  if (value == null || value === "") return null;
  const date =
    typeof value === "string" && value.length >= 10
      ? startOfDay(new Date(`${value.slice(0, 10)}T00:00:00`))
      : startOfDay(new Date(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function normalizeOwnerProductProcessStatus(
  raw?: string | null,
): OwnerProductProcessStatus | null {
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  return OWNER_PRODUCT_PROCESS_STATUSES.includes(trimmed as OwnerProductProcessStatus)
    ? (trimmed as OwnerProductProcessStatus)
    : null;
}

function listingStart(input: OwnerProductListingDates): Date | null {
  return parseDateOnly(input.publishedAt) ?? parseDateOnly(input.createdAt);
}

/** Same rules as client `resolveEffectiveProcessStatus`. */
export function resolveEffectiveOwnerProductProcessStatus(
  input: OwnerProductListingDates,
): OwnerProductProcessStatus | null {
  const status = normalizeOwnerProductProcessStatus(input.processStatus);
  const today = startOfDay(new Date());
  const harvestDate = parseDateOnly(input.harvestedAt);

  if (status === "BEFORE_HARVEST") {
    if (!harvestDate || harvestDate.getTime() > today.getTime()) return "BEFORE_HARVEST";
    const readyUntil = addDays(harvestDate, READY_TO_HARVEST_FLIP_DAYS);
    return today.getTime() < readyUntil.getTime() ? "READY_TO_HARVEST" : "HARVESTING";
  }

  if (status === "READY_TO_HARVEST") {
    const anchor = harvestDate ?? listingStart(input);
    if (!anchor) return "READY_TO_HARVEST";
    const readyUntil = addDays(anchor, READY_TO_HARVEST_FLIP_DAYS);
    return today.getTime() < readyUntil.getTime() ? "READY_TO_HARVEST" : "HARVESTING";
  }

  if (!status && harvestDate) {
    return harvestDate.getTime() <= today.getTime() ? "HARVESTING" : "BEFORE_HARVEST";
  }

  return status;
}

function isListingOlderThanOneMonth(
  publishedAt?: string | Date | null,
  createdAt?: string | Date | null,
): boolean {
  const date = parseDateOnly(publishedAt) ?? parseDateOnly(createdAt);
  if (!date) return false;
  const monthAgo = startOfDay(new Date());
  monthAgo.setMonth(monthAgo.getMonth() - 1);
  return date.getTime() < monthAgo.getTime();
}

function isPast(end: Date): boolean {
  return startOfDay(new Date()).getTime() >= end.getTime();
}

/** Same rules as client `isProductListingExpired`. */
export function isOwnerProductListingExpired(input: OwnerProductListingDates): boolean {
  const stored = normalizeOwnerProductProcessStatus(input.processStatus);
  const today = startOfDay(new Date());
  const start = listingStart(input);
  const harvestDate = parseDateOnly(input.harvestedAt);
  const duration =
    resolveHarvestWindowDays(
      stored === "BEFORE_HARVEST" || stored === "READY_TO_HARVEST" || stored === "HARVESTING"
        ? stored
        : "HARVESTING",
      input.harvestWindowDays,
    ) ?? HARVEST_DURATION_FALLBACK_DAYS;

  if (stored === "PRE_SALE") {
    if (!start) return false;
    return isPast(addDays(start, normalizePreSaleDays(input.preSaleDays)));
  }

  if (stored === "HARVESTED") {
    if (!start) return false;
    return isPast(addDays(start, READY_TO_SHIP_DISPLAY_DAYS));
  }

  if (stored === "BEFORE_HARVEST" || (!stored && harvestDate)) {
    if (!harvestDate) return isListingOlderThanOneMonth(input.publishedAt, input.createdAt);
    if (harvestDate.getTime() > today.getTime()) return false;
    return isPast(addDays(harvestDate, READY_TO_HARVEST_FLIP_DAYS + duration));
  }

  if (stored === "READY_TO_HARVEST") {
    const anchor = harvestDate ?? start;
    if (!anchor) return false;
    return isPast(addDays(anchor, READY_TO_HARVEST_FLIP_DAYS + duration));
  }

  if (stored === "HARVESTING") {
    if (harvestDate) return isPast(addDays(harvestDate, READY_TO_HARVEST_FLIP_DAYS + duration));
    if (!start) return false;
    return isPast(addDays(start, duration));
  }

  return isListingOlderThanOneMonth(input.publishedAt, input.createdAt);
}

/**
 * Map pins: only field products still in قبل از برداشت / در حال برداشت,
 * and not yet past Aval expiry (استعلام موجودی).
 */
export function isOwnerProductEligibleForMap(input: OwnerProductListingDates): boolean {
  if (isOwnerProductListingExpired(input)) return false;
  const effective = resolveEffectiveOwnerProductProcessStatus(input);
  return effective === "BEFORE_HARVEST" || effective === "HARVESTING";
}
