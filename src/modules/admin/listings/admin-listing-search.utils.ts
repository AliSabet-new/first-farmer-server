import { like, or, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

import { toLatinDigits } from "@/common/utils/phone";
import { users } from "@/config";

/** Title/description + owner phone search for admin listing tables. */
export function buildAdminListingOwnerSearch(
  search: string | undefined,
  titleCol: MySqlColumn,
  descriptionCol: MySqlColumn,
): SQL | undefined {
  if (!search?.trim()) return undefined;

  const latin = toLatinDigits(search.trim());
  if (!latin) return undefined;

  const digitsOnly = latin.replace(/\D/g, "");
  const phoneNeedle =
    digitsOnly.length >= 3 && /^[\d\s+\-()]+$/.test(latin) ? digitsOnly : latin;

  return or(
    like(titleCol, `%${latin}%`),
    like(descriptionCol, `%${latin}%`),
    like(users.phone, `%${phoneNeedle}%`),
  );
}
