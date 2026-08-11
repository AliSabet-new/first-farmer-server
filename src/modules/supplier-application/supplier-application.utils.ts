import {
  SUPPLIER_ACTIVITY_SCOPES,
  SUPPLIER_COOPERATION_TYPES,
  SUPPLIER_PAYMENT_TERMS,
  SUPPLIER_ROLES,
  SUPPLIER_TRANSACTION_TYPES,
} from "@/config/schema/enums";
import { parseJsonArray } from "@/common";

export type SupplierRole = (typeof SUPPLIER_ROLES)[number];
export type SupplierActivityScope = (typeof SUPPLIER_ACTIVITY_SCOPES)[number];
export type SupplierTransactionType = (typeof SUPPLIER_TRANSACTION_TYPES)[number];
export type SupplierCooperationType = (typeof SUPPLIER_COOPERATION_TYPES)[number];
export type SupplierPaymentTerm = (typeof SUPPLIER_PAYMENT_TERMS)[number];

const LEGACY_SCOPE_ALIASES: Record<string, SupplierActivityScope> = {
  CASH_PURCHASE: "CASH",
  CREDIT_PURCHASE: "CREDIT",
};

const TRANSACTION_SET = new Set<string>(SUPPLIER_TRANSACTION_TYPES);
const COOPERATION_SET = new Set<string>(SUPPLIER_COOPERATION_TYPES);
const PAYMENT_SET = new Set<string>(SUPPLIER_PAYMENT_TERMS);

export const normalizeActivityScope = (value: string): SupplierActivityScope | null => {
  const aliased = LEGACY_SCOPE_ALIASES[value] ?? value;
  return (SUPPLIER_ACTIVITY_SCOPES as readonly string[]).includes(aliased)
    ? (aliased as SupplierActivityScope)
    : null;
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

export const parseIdArray = (value: unknown): number[] =>
  parseJsonArray<unknown>(value)
    .map((item) => Number(item))
    .filter((item) => Number.isInteger(item) && item > 0);

export const parseSupplierRoles = (value: unknown): SupplierRole[] => {
  const allowed = new Set<string>(SUPPLIER_ROLES);
  return parseJsonArray<unknown>(value).filter(
    (item): item is SupplierRole => typeof item === "string" && allowed.has(item),
  );
};

export const parseActivityScopes = (value: unknown): SupplierActivityScope[] => {
  const seen = new Set<string>();
  const result: SupplierActivityScope[] = [];

  for (const item of parseJsonArray<unknown>(value)) {
    if (typeof item !== "string") continue;
    const normalized = normalizeActivityScope(item);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }

  return result;
};

export const splitActivityScopes = (scopes: SupplierActivityScope[]) => ({
  transactionTypes: scopes.filter((scope): scope is SupplierTransactionType => TRANSACTION_SET.has(scope)),
  cooperationTypes: scopes.filter((scope): scope is SupplierCooperationType => COOPERATION_SET.has(scope)),
  paymentTerms: scopes.filter((scope): scope is SupplierPaymentTerm => PAYMENT_SET.has(scope)),
});

export const mergeActivityScopes = (input: {
  transactionTypes?: SupplierTransactionType[] | null;
  cooperationTypes?: SupplierCooperationType[] | null;
  paymentTerms?: SupplierPaymentTerm[] | null;
  activityScopes?: SupplierActivityScope[] | null;
}) => {
  if (input.activityScopes?.length) {
    return parseActivityScopes(input.activityScopes);
  }

  return parseActivityScopes([
    ...(input.transactionTypes ?? []),
    ...(input.cooperationTypes ?? []),
    ...(input.paymentTerms ?? []),
  ]);
};
