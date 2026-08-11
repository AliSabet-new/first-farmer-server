import { desc, sql, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

/** Unpublished listings (no publish date or scheduled in the future) sort to the top. */
export function adminListingUnpublishedFirst(publishedAtCol: MySqlColumn): SQL {
  return desc(sql`(${publishedAtCol} IS NULL OR ${publishedAtCol} > NOW())`);
}
