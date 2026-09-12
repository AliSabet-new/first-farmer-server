import { parseJsonArray, parseStringArray } from "@/common";
import {
  EQUIPMENT_ACTIVITY_CATEGORIES,
  INPUTS_ACTIVITY_CATEGORIES,
  PRODUCT_ACTIVITY_CATEGORIES,
  type BusinessKind,
} from "@/config/schema/enums";
import type { SupplyMarketplaceSettings } from "@modules/platform-settings/platform-settings.registry";

/** Specialty codes that may gate inbox matching — free-text variety is excluded. */
const KNOWN_SUPPLY_ACTIVITY_CATEGORIES = new Set<string>([
  ...PRODUCT_ACTIVITY_CATEGORIES,
  ...INPUTS_ACTIVITY_CATEGORIES,
  ...EQUIPMENT_ACTIVITY_CATEGORIES,
]);

export type SupplierMatchProfile = {
  businessId: number;
  trustLevel: number;
  activityCategories: string[];
  coverageProvinceIds: number[];
  coverageNationwide: boolean;
  coverageExport: boolean;
  /** Stack HQ city — for future request→supplier geo routing. */
  cityId: number | null;
  provinceId: number | null;
};

/** Build a match profile from raw DB JSON columns (may be arrays or strings). */
export function buildSupplierMatchProfile(input: {
  businessId: number;
  trustLevel?: number | null;
  activityCategories?: unknown;
  coverageProvinceIds?: unknown;
  coverageNationwide?: boolean | null;
  coverageExport?: boolean | null;
  cityId?: number | null;
  provinceId?: number | null;
}): SupplierMatchProfile {
  return {
    businessId: input.businessId,
    trustLevel: input.trustLevel ?? 1,
    activityCategories: normalizeCategories(input.activityCategories),
    coverageProvinceIds: normalizeProvinceIds(input.coverageProvinceIds),
    coverageNationwide: Boolean(input.coverageNationwide),
    coverageExport: Boolean(input.coverageExport),
    cityId: input.cityId ?? null,
    provinceId: input.provinceId ?? null,
  };
}

export type RequestMatchRow = {
  id: number;
  visibility: string;
  requestKind: string;
  status: string;
  cityId: number | null;
  activityCategories: string[] | null;
  waveGoldOpensAt: Date | string | null;
  waveGreenOpensAt: Date | string | null;
  waveBaseOpensAt: Date | string | null;
  targetBusinessId: number | null;
  promotionTier: string;
  pinUntil: Date | string | null;
  quickUntil: Date | string | null;
  createdAt: Date | string;
};

function toDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeCategories(value: unknown): string[] {
  return parseStringArray(value);
}

function normalizeProvinceIds(value: unknown): number[] {
  return parseJsonArray<unknown>(value)
    .map((item) => Number(item))
    .filter((n) => Number.isFinite(n));
}

/** Wave unlock timestamps from approval time + platform delays. */
export function computeWaveOpensAt(
  approvedAt: Date,
  waves: SupplyMarketplaceSettings["waves"],
): { gold: Date; green: Date; base: Date } {
  const gold = new Date(approvedAt);
  const green = new Date(approvedAt.getTime() + waves.greenDelayHours * 60 * 60 * 1000);
  const base = new Date(approvedAt.getTime() + waves.baseDelayHours * 60 * 60 * 1000);
  return { gold, green, base };
}

export type WaveMatchOptions = {
  /** When false (Phase 0 default), skip trust-wave delays. */
  enabled?: boolean;
};

/** Trust wave gate for OPEN requests (DIRECT always passes). */
export function isWaveUnlockedForTrust(
  request: Pick<
    RequestMatchRow,
    "visibility" | "waveGoldOpensAt" | "waveGreenOpensAt" | "waveBaseOpensAt"
  >,
  trustLevel: number,
  now = new Date(),
  options: WaveMatchOptions = {},
): boolean {
  if (request.visibility === "DIRECT") return true;
  // Phase 0: waves stay off until platform setting waves.enabled === true.
  if (options.enabled !== true) return true;

  const gold = toDate(request.waveGoldOpensAt);
  const green = toDate(request.waveGreenOpensAt);
  const base = toDate(request.waveBaseOpensAt);

  // Legacy rows approved before wave columns existed.
  if (!gold && !green && !base) return true;

  const unlockAt =
    trustLevel >= 3 ? gold : trustLevel >= 2 ? green : base;
  if (!unlockAt) return true;
  return unlockAt.getTime() <= now.getTime();
}

export function categoriesOverlap(
  requestCategories: unknown,
  supplierCategories: unknown,
): boolean {
  const requested = normalizeCategories(requestCategories);
  // Unscoped RFPs are visible to any specialty in coverage (still gated by coverage/wave).
  if (requested.length === 0) return true;
  // PRODUCT forms store free-text variety in productType and historically copied it into
  // activityCategories. Those strings never match specialty enums (FRUIT, VEGETABLES, …)
  // and must not hide the request from otherwise-matching suppliers.
  const specialtyRequested = requested.filter((category) =>
    KNOWN_SUPPLY_ACTIVITY_CATEGORIES.has(category),
  );
  if (specialtyRequested.length === 0) return true;
  const supplier = normalizeCategories(supplierCategories);
  // No specialty on the child profile → do not surface category-scoped OPEN RFPs.
  if (supplier.length === 0) return false;
  return specialtyRequested.some((category) => supplier.includes(category));
}

export function coverageMatches(
  requestCityId: number | null | undefined,
  requestProvinceId: number | null | undefined,
  supplier: Pick<
    SupplierMatchProfile,
    "coverageProvinceIds" | "coverageNationwide" | "coverageExport"
  >,
): boolean {
  if (supplier.coverageNationwide || supplier.coverageExport) return true;
  if (requestCityId == null) return true;
  const provinces = normalizeProvinceIds(supplier.coverageProvinceIds);
  // Located RFPs require an explicit coverage list when not nationwide/export.
  if (provinces.length === 0) return false;
  if (requestProvinceId == null) return true;
  return provinces.includes(requestProvinceId);
}

export function isSupplierInboxMatch(
  request: RequestMatchRow,
  supplier: SupplierMatchProfile,
  cityProvinceById: Map<number, number>,
  now = new Date(),
  waveOptions: WaveMatchOptions = { enabled: false },
): boolean {
  if (request.requestKind === "PRICE_INQUIRY") return false;
  if (request.visibility === "DIRECT") {
    return request.targetBusinessId === supplier.businessId;
  }
  if (request.visibility !== "OPEN") return false;
  if (!isWaveUnlockedForTrust(request, supplier.trustLevel, now, waveOptions)) return false;

  const provinceId = request.cityId != null ? (cityProvinceById.get(request.cityId) ?? null) : null;
  if (!coverageMatches(request.cityId, provinceId, supplier)) return false;
  return categoriesOverlap(request.activityCategories, supplier.activityCategories);
}

/** Pin > Quick > recency for supplier inbox ordering. */
export function compareInboxRequests(a: RequestMatchRow, b: RequestMatchRow, now = new Date()): number {
  const pinScore = (row: RequestMatchRow) => {
    const until = toDate(row.pinUntil);
    return row.promotionTier === "PINNED" && until != null && until.getTime() > now.getTime() ? 2 : 0;
  };
  const quickScore = (row: RequestMatchRow) => {
    const until = toDate(row.quickUntil);
    return row.promotionTier === "QUICK" && until != null && until.getTime() > now.getTime() ? 1 : 0;
  };

  const aBoost = pinScore(a) || quickScore(a);
  const bBoost = pinScore(b) || quickScore(b);
  if (aBoost !== bBoost) return bBoost - aBoost;

  const aCreated = toDate(a.createdAt)?.getTime() ?? 0;
  const bCreated = toDate(b.createdAt)?.getTime() ?? 0;
  return bCreated - aCreated;
}

export function resolveMaxBidsForRequest(
  request: {
    visibility: string;
    maxBidCount: number | null;
    bidSlotsPurchased?: number | null;
    promotionTier?: string | null;
    pinUntil?: Date | string | null;
    quickUntil?: Date | string | null;
  },
  settings: SupplyMarketplaceSettings,
  now = new Date(),
): number | null {
  const pinUntil = toDate(request.pinUntil);
  if (
    settings.bidLimits.pinIncludesUnlimitedBids &&
    request.promotionTier === "PINNED" &&
    pinUntil != null &&
    pinUntil.getTime() > now.getTime()
  ) {
    return null;
  }

  let base =
    request.maxBidCount != null
      ? request.maxBidCount
      : request.visibility === "DIRECT"
        ? settings.bidLimits.defaultMaxBidsDirect
        : settings.bidLimits.defaultMaxBidsOpen;
  if (base == null) return null;

  const purchased = Math.max(0, Number(request.bidSlotsPurchased ?? 0));
  const quickUntil = toDate(request.quickUntil);
  const quickBonus =
    request.promotionTier === "QUICK" && quickUntil != null && quickUntil.getTime() > now.getTime()
      ? settings.bidLimits.quickBonusSlots
      : 0;

  return base + purchased + quickBonus;
}

export function computeContractAmounts(input: {
  agreedPrice: string | number;
  quantity: string | number;
  depositAmount?: string | number | null;
}) {
  const price = Number(input.agreedPrice);
  const qty = Number(input.quantity);
  const contractTotal = Number.isFinite(price) && Number.isFinite(qty) ? price * qty : 0;
  const deposit = Number(input.depositAmount ?? 0);
  const safeDeposit = Number.isFinite(deposit) && deposit > 0 ? Math.min(deposit, contractTotal) : 0;
  const finalDueAmount = contractTotal > 0 ? contractTotal - safeDeposit : null;
  return { contractTotal, depositAmount: safeDeposit, finalDueAmount };
}

export function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

export type SupplyStackKind = BusinessKind;
