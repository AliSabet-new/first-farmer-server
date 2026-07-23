import {
  SUPPLIER_ACTIVITY_SCOPES,
  SUPPLIER_CAPACITY_PERIODS,
  SUPPLIER_CAPACITY_UNITS,
  SUPPLIER_ROLES,
} from "@/config/schema/enums";

export type SupplierRole = (typeof SUPPLIER_ROLES)[number];
export type SupplierActivityScope = (typeof SUPPLIER_ACTIVITY_SCOPES)[number];
export type SupplierCapacityUnit = (typeof SUPPLIER_CAPACITY_UNITS)[number];
export type SupplierCapacityPeriod = (typeof SUPPLIER_CAPACITY_PERIODS)[number];

const CAPACITY_UNIT_LABEL: Record<SupplierCapacityUnit, string> = {
  KG: "کیلوگرم",
  TON: "تن",
};

const CAPACITY_PERIOD_LABEL: Record<SupplierCapacityPeriod, string> = {
  DAY: "روز",
  WEEK: "هفته",
  MONTH: "ماه",
  YEAR: "سال",
};

export const formatSupplierCapacityNotes = (input: {
  amount?: number | null;
  unit?: SupplierCapacityUnit | null;
  period?: SupplierCapacityPeriod | null;
}) => {
  if (input.amount == null || !input.unit || !input.period) return null;
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return `${amount.toLocaleString("fa-IR")} ${CAPACITY_UNIT_LABEL[input.unit]} در ${CAPACITY_PERIOD_LABEL[input.period]}`;
};

export const formatSupplierCoverageNotes = (input: {
  provinceNames?: string[];
  nationwide?: boolean;
  exportCapable?: boolean;
}) => {
  const parts: string[] = [];
  if (input.nationwide) parts.push("سراسر ایران");
  if (input.exportCapable) parts.push("صادرات");
  for (const name of input.provinceNames ?? []) {
    const trimmed = name.trim();
    if (trimmed && !parts.includes(trimmed)) parts.push(trimmed);
  }
  return parts.length > 0 ? parts.join("، ") : null;
};

export const parseIdArray = (value: unknown): number[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => Number(item))
    .filter((item) => Number.isInteger(item) && item > 0);
};

export const parseSupplierRoles = (value: unknown): SupplierRole[] => {
  if (!Array.isArray(value)) return [];
  const allowed = new Set<string>(SUPPLIER_ROLES);
  return value.filter((item): item is SupplierRole => typeof item === "string" && allowed.has(item));
};

export const parseActivityScopes = (value: unknown): SupplierActivityScope[] => {
  if (!Array.isArray(value)) return [];
  const allowed = new Set<string>(SUPPLIER_ACTIVITY_SCOPES);
  return value.filter(
    (item): item is SupplierActivityScope => typeof item === "string" && allowed.has(item),
  );
};
