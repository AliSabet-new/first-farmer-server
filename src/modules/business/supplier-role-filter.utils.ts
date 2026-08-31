import { sql, type AnyColumn, type SQL } from "drizzle-orm";

import type { BusinessKind } from "@/config/schema/enums";
import { INPUTS_SUPPLIER_ROLES, PRODUCT_SUPPLIER_ROLES } from "@/config/schema/enums";
import { normalizeSupplierRole } from "@modules/business/supplier-specialty-form";

const PRODUCT_ROLE_FILTER_ALIASES: Record<string, readonly string[]> = {
  SORTING: ["SORTING", "PACKHOUSE"],
};

const allowedRolesForKind = (kind: BusinessKind) =>
  new Set<string>(kind === "INPUTS" ? INPUTS_SUPPLIER_ROLES : PRODUCT_SUPPLIER_ROLES);

/** Map a public feed role filter to stored role codes (with legacy aliases). */
export const resolveSupplierRoleFilterCandidates = (
  kind: BusinessKind,
  role?: string | null,
): readonly string[] | null => {
  const raw = role?.trim().toUpperCase();
  if (!raw) return null;

  const normalized = normalizeSupplierRole(raw);
  const allowed = allowedRolesForKind(kind);
  if (!allowed.has(normalized)) return null;

  if (kind === "PRODUCT") {
    return PRODUCT_ROLE_FILTER_ALIASES[normalized] ?? [normalized];
  }

  return [normalized];
};

const jsonArrayLiteral = (codes: readonly string[]) =>
  `'${JSON.stringify([...codes]).replace(/'/g, "''")}'`;

/**
 * Match suppliers whose `roles` JSON array contains any of `codes`.
 * Suppliers may hold multiple roles; this is membership semantics, not exact-array equality.
 */
export const supplierRoleMembershipWhere = (
  rolesColumn: AnyColumn,
  codes: readonly string[],
): SQL | undefined => {
  const uniqueCodes = [...new Set(codes.map((code) => code.trim().toUpperCase()).filter(Boolean))];
  if (uniqueCodes.length === 0) return undefined;

  const overlapJson = sql.raw(jsonArrayLiteral(uniqueCodes));
  const containsClauses = uniqueCodes.map(
    (code) =>
      sql`JSON_CONTAINS(COALESCE(${rolesColumn}, JSON_ARRAY()), ${sql.raw(`'"${code.replace(/'/g, "''")}"'`)})`,
  );
  const searchClauses = uniqueCodes.map(
    (code) => sql`JSON_SEARCH(COALESCE(${rolesColumn}, JSON_ARRAY()), 'one', ${code}) IS NOT NULL`,
  );
  const likeClauses = uniqueCodes.map(
    (code) => sql`CAST(${rolesColumn} AS CHAR) LIKE ${`%"${code}"%`}`,
  );
  const scalarClauses = uniqueCodes.map((code) => sql`JSON_UNQUOTE(${rolesColumn}) = ${code}`);

  return sql`(
    JSON_OVERLAPS(COALESCE(${rolesColumn}, JSON_ARRAY()), CAST(${overlapJson} AS JSON))
    OR ${sql.join(containsClauses, sql` OR `)}
    OR ${sql.join(searchClauses, sql` OR `)}
    OR ${sql.join(likeClauses, sql` OR `)}
    OR ${sql.join(scalarClauses, sql` OR `)}
  )`;
};
