import { and, eq, isNull, lte, or, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

type PublishableArticleCols = {
  status: MySqlColumn;
  approvalStatus: MySqlColumn;
  deletedAt: MySqlColumn;
  publishedAt: MySqlColumn;
};

export function publishableArticleWhere(cols: PublishableArticleCols, now = new Date()) {
  return and(
    eq(cols.status, "PUBLISHED"),
    eq(cols.approvalStatus, "APPROVED"),
    isNull(cols.deletedAt),
    or(isNull(cols.publishedAt), lte(cols.publishedAt, now)),
  );
}

export function mergeArticleWhere(...parts: (SQL | undefined)[]) {
  return and(...parts.filter(Boolean));
}
