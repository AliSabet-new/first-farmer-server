import { eq, inArray, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

import { LISTING_TYPES } from "@/config/schema/enums";

type ListingType = (typeof LISTING_TYPES)[number];

/** Feed filter: SELL includes legacy SALE rows. */
export function listingTypeFeedWhere(
  listingTypeCol: MySqlColumn,
  listingType?: ListingType,
): SQL | undefined {
  if (!listingType) return undefined;

  if (listingType === "SELL") {
    return inArray(listingTypeCol, ["SELL", "SALE"]);
  }

  return eq(listingTypeCol, listingType);
}
