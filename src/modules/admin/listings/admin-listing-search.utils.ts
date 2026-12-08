import { like, or, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

import { foldPersianForSearch, persianLike } from "@/common/utils/persian-search.utils";
import { toLatinDigits } from "@/common/utils/phone";
import { users } from "@/config";

/** Title, description, listing code, and owner phone search for admin listing tables. */
export function buildAdminListingOwnerSearch(
  search: string | undefined,
  titleCol: MySqlColumn,
  descriptionCol: MySqlColumn,
  orderCodeCol?: MySqlColumn,
): SQL | undefined {
  if (!search?.trim()) return undefined;

  const latin = toLatinDigits(search.trim());
  if (!latin) return undefined;

  const folded = foldPersianForSearch(latin);
  if (!folded) return undefined;

  const digitsOnly = latin.replace(/\D/g, "");
  const phoneNeedle =
    digitsOnly.length >= 3 && /^[\d\s+\-()]+$/.test(latin) ? digitsOnly : latin;

  return or(
    persianLike(titleCol, latin),
    persianLike(descriptionCol, latin),
    like(users.phone, `%${phoneNeedle}%`),
    orderCodeCol ? like(orderCodeCol, `%${latin}%`) : undefined,
  );
}
