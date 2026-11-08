import { OWNER_PRODUCT_PROCESS_STATUSES } from "@/config/schema/enums";

import {
  READY_TO_HARVEST_FLIP_DAYS,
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

function daysSinceListingStart(
  publishedAt?: string | Date | null,
  createdAt?: string | Date | null,
): number | null {
  const date = parseDateOnly(publishedAt) ?? parseDateOnly(createdAt);
  if (!date) return null;
  const today = startOfDay(new Date());
  return Math.floor((today.getTime() - date.getTime()) / (24 * 60 * 60 * 1000));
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

function isHarvestingTimeReached(harvestedAt?: string | Date | null): boolean {
  const harvestDate = parseDateOnly(harvestedAt);
  if (!harvestDate) return false;
  return harvestDate.getTime() <= startOfDay(new Date()).getTime();
}

function isReadyToHarvestShowingAsHarvesting(
  processStatus: OwnerProductProcessStatus | null,
  publishedAt?: string | Date | null,
  createdAt?: string | Date | null,
): boolean {
  if (processStatus !== "READY_TO_HARVEST") return false;
  const days = daysSinceListingStart(publishedAt, createdAt);
  return days != null && days >= READY_TO_HARVEST_FLIP_DAYS;
}

/** Same rules as client `resolveEffectiveProcessStatus`. */
export function resolveEffectiveOwnerProductProcessStatus(
  input: OwnerProductListingDates,
): OwnerProductProcessStatus | null {
  const status = normalizeOwnerProductProcessStatus(input.processStatus);

  if (isReadyToHarvestShowingAsHarvesting(status, input.publishedAt, input.createdAt)) {
    return "HARVESTING";
  }

  if (input.harvestedAt != null) {
    if (isHarvestingTimeReached(input.harvestedAt)) {
      if (status === "HARVESTED" || status === "HARVESTING") return status;
      return "HARVESTING";
    }
    if (!status) return "BEFORE_HARVEST";
  }

  return status;
}

function getProcessStatusExpiryDays(input: OwnerProductListingDates): number | null {
  const status = normalizeOwnerProductProcessStatus(input.processStatus);
  if (status === "PRE_SALE") return normalizePreSaleDays(input.preSaleDays);
  return resolveHarvestWindowDays(status, input.harvestWindowDays);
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

function computeFixedStatusExpiry(
  expiryDays: number,
  publishedAt?: string | Date | null,
  createdAt?: string | Date | null,
): boolean {
  const listingStart = parseDateOnly(publishedAt) ?? parseDateOnly(createdAt);
  if (!listingStart) return false;
  const endDate = new Date(listingStart);
  endDate.setDate(endDate.getDate() + expiryDays);
  return startOfDay(new Date()).getTime() > endDate.getTime();
}

function computeHarvestDateExpiry(harvestedAt: string | Date): boolean {
  const inputDate = parseDateOnly(harvestedAt);
  if (!inputDate) return false;
  const endDate = new Date(inputDate);
  endDate.setDate(endDate.getDate() + 15);
  return startOfDay(new Date()).getTime() > endDate.getTime();
}

/** Same rules as client `isProductListingExpired`. */
export function isOwnerProductListingExpired(input: OwnerProductListingDates): boolean {
  const normalizedStatus = resolveEffectiveOwnerProductProcessStatus(input);
  const fixedDays = getProcessStatusExpiryDays({
    ...input,
    processStatus: normalizedStatus,
  });

  if (fixedDays != null) {
    return computeFixedStatusExpiry(fixedDays, input.publishedAt, input.createdAt);
  }

  if (
    input.harvestedAt != null &&
    (normalizedStatus === "BEFORE_HARVEST" || !normalizedStatus)
  ) {
    return computeHarvestDateExpiry(input.harvestedAt);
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
