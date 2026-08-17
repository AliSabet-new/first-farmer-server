import { desc, sql, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

/** Unpublished / scheduled listings sort to the top. */
export function adminListingUnpublishedFirst(publishedAtCol: MySqlColumn): SQL {
  return desc(sql`(${publishedAtCol} IS NULL OR ${publishedAtCol} > NOW())`);
}

/**
 * Ads/products queue: pending & unpublished first, then live, rejected last.
 */
export function adminListingQueueOrder(publishedAtCol: MySqlColumn, approvalStatusCol: MySqlColumn): SQL {
  return desc(sql`(CASE
    WHEN ${approvalStatusCol} = 'REJECTED' THEN 0
    WHEN ${approvalStatusCol} <> 'APPROVED'
      OR ${publishedAtCol} IS NULL
      OR ${publishedAtCol} > NOW() THEN 2
    ELSE 1
  END)`);
}
