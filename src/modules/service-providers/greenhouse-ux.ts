/**
 * Greenhouse UX labels (server-side) — keep in sync with client greenhouse-ux.ts.
 * Never expose raw domain enums in serialized card copy.
 */

export const GREENHOUSE_INTENT_LABELS: Record<string, string> = {
  BUY_INVENTORY: "نشا و نهال",
  RESERVE_CAPACITY: "سفارش تولید نشا",
  RENT_SPACE: "اجاره فضای گلخانه",
  CUSTOM: "ثبت درخواست",
};

export const GREENHOUSE_UNIT_LABELS: Record<string, string> = {
  TRAY: "سینی",
  PLANT: "نشا",
  POT: "گلدان",
  M2: "متر مربع",
  BAG: "کیسه",
  PACKET: "پاکت",
  SEED: "دانه",
  KG: "کیلو",
  SACK: "گونی",
};

export const GREENHOUSE_OFFER_STATUS_LABELS = {
  READY: "آماده تحویل",
  IN_PRODUCTION: "در حال تولید",
  ORDERABLE: "قابل سفارش",
  UNAVAILABLE: "ناموجود",
} as const;

export type GreenhouseOfferStatus = keyof typeof GREENHOUSE_OFFER_STATUS_LABELS;

export function greenhouseUnitLabel(unit: string | null | undefined): string {
  if (!unit) return "";
  return GREENHOUSE_UNIT_LABELS[unit] ?? unit;
}

export function resolveGreenhouseOfferStatus(input: {
  kind: "inventory" | "capacity";
  supplyMode?: string | null;
  listingStatus?: string | null;
  poolStatus?: string | null;
  visibility?: string | null;
  available?: number | null;
}): GreenhouseOfferStatus {
  if (input.visibility === "HIDDEN") return "UNAVAILABLE";
  if (input.kind === "inventory") {
    if (input.listingStatus === "DEPLETED" || input.listingStatus === "WITHDRAWN") {
      return "UNAVAILABLE";
    }
    if (input.supplyMode === "SEED_TO_SEEDLING") return "ORDERABLE";
    if ((input.available ?? 0) <= 0) return "UNAVAILABLE";
    return "READY";
  }
  if (input.poolStatus === "CLOSED") return "UNAVAILABLE";
  if ((input.available ?? 0) <= 0) return "UNAVAILABLE";
  return "ORDERABLE";
}

export function greenhouseOfferStatusLabel(status: GreenhouseOfferStatus): string {
  return GREENHOUSE_OFFER_STATUS_LABELS[status];
}
