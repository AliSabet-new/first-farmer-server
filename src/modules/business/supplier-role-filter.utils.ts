import { sql, type AnyColumn, type SQL } from "drizzle-orm";

import type { BusinessKind, GoodsBusinessKind } from "@/config/schema/enums";
import { EQUIPMENT_SUPPLIER_ROLES, INPUTS_SUPPLIER_ROLES, PRODUCT_SUPPLIER_ROLES } from "@/config/schema/enums";
import { normalizeSupplierRole } from "@modules/business/supplier-specialty-form";
import { assertGoodsBusinessKind } from "@modules/supply/supply-kind.utils";

const PRODUCT_ROLE_FILTER_ALIASES: Record<string, readonly string[]> = {
  SORTING: ["SORTING", "PACKHOUSE"],
};

const allowedRolesForKind = (kind: GoodsBusinessKind) => {
  if (kind === "INPUTS") return new Set<string>(INPUTS_SUPPLIER_ROLES);
  if (kind === "EQUIPMENT") return new Set<string>(EQUIPMENT_SUPPLIER_ROLES);
  return new Set<string>(PRODUCT_SUPPLIER_ROLES);
};

/** Map a public feed role filter to stored role codes (with legacy aliases). Goods suppliers only. */
export const resolveSupplierRoleFilterCandidates = (
  kind: BusinessKind,
  role?: string | null,
): readonly string[] | null => {
  const goodsKind = assertGoodsBusinessKind(kind);
  const raw = role?.trim().toUpperCase();
  if (!raw) return null;

  const normalized = normalizeSupplierRole(raw);
  const allowed = allowedRolesForKind(goodsKind);
  if (!allowed.has(normalized)) return null;

  if (goodsKind === "PRODUCT") {
    return PRODUCT_ROLE_FILTER_ALIASES[normalized] ?? [normalized];
  }
  return [normalized];
};

const jsonStringLiteral = (code: string) => `"${code.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

/**
 * Match suppliers whose `roles` JSON array contains any of `codes`.
 * Suppliers may hold multiple roles; this is membership semantics, not exact-array equality.
 *
 * Avoids JSON_OVERLAPS (MySQL 8.0.17+ only; not available on MariaDB).
 */
export const supplierRoleMembershipWhere = (
  rolesColumn: AnyColumn,
  codes: readonly string[],
): SQL | undefined => {
  const uniqueCodes = [...new Set(codes.map((code) => code.trim().toUpperCase()).filter(Boolean))];
  if (uniqueCodes.length === 0) return undefined;

  const containsClauses = uniqueCodes.map(
    (code) =>
      sql`JSON_CONTAINS(COALESCE(${rolesColumn}, JSON_ARRAY()), ${sql.raw(`'${jsonStringLiteral(code)}'`)})`,
  );
  const searchClauses = uniqueCodes.map(
    (code) => sql`JSON_SEARCH(COALESCE(${rolesColumn}, JSON_ARRAY()), 'one', ${code}) IS NOT NULL`,
  );
  const likeClauses = uniqueCodes.map(
    (code) => sql`CAST(${rolesColumn} AS CHAR) LIKE ${`%"${code}"%`}`,
  );
  const scalarClauses = uniqueCodes.map((code) => sql`JSON_UNQUOTE(${rolesColumn}) = ${code}`);

  return sql`(
    ${sql.join(containsClauses, sql` OR `)}
    OR ${sql.join(searchClauses, sql` OR `)}
    OR ${sql.join(likeClauses, sql` OR `)}
    OR ${sql.join(scalarClauses, sql` OR `)}
  )`;
};
