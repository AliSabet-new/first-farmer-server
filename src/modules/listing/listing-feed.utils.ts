import { and, eq, gte, inArray, isNull, like, lte, or, sql, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

export const PUBLISHED_WITHIN = ["today", "yesterday", "older"] as const;
export type PublishedWithin = (typeof PUBLISHED_WITHIN)[number];

const MS_DAY = 24 * 60 * 60 * 1000;

export function publishedWithinBounds(within?: PublishedWithin): { from?: Date; to?: Date } {
  if (!within) return {};

  const now = Date.now();
  const last24h = new Date(now - MS_DAY);
  const last48h = new Date(now - 2 * MS_DAY);

  if (within === "today") return { from: last24h };
  if (within === "yesterday") return { from: last48h, to: last24h };
  return { to: last48h };
}

type PublishableCols = {
  status: MySqlColumn;
  approvalStatus: MySqlColumn;
  deletedAt: MySqlColumn;
  publishedAt: MySqlColumn;
};

export function publishableFeedWhere(cols: PublishableCols, now = new Date()) {
  return and(
    eq(cols.status, "ACTIVE"),
    eq(cols.approvalStatus, "APPROVED"),
    isNull(cols.deletedAt),
    or(isNull(cols.publishedAt), lte(cols.publishedAt, now)),
  );
}

export function listingSearchWhere(titleCol: MySqlColumn, search?: string) {
  const term = search?.trim();
  if (!term) return undefined;
  return like(titleCol, `%${term}%`);
}

function escapeMysqlRegexp(value: string) {
  return value.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
}

/**
 * Match the term as its own word. «جو» hits «فروش جو» and «جو دیم», and skips «بزرجو».
 * Letters and digits (including Persian) stay inside the word; spaces, punctuation, and ZWNJ split words.
 */
export function listingWordSearchWhere(titleCol: MySqlColumn, search?: string) {
  const term = search?.trim();
  if (!term) return undefined;
  const escaped = escapeMysqlRegexp(term);
  const boundary = "[^\\p{L}\\p{N}_]";
  const pattern = `(^|${boundary})${escaped}(${boundary}|$)`;
  return sql`${titleCol} REGEXP ${pattern}`;
}

/** Match listings in any of the resolved category ids (parent + descendants). */
export function listingCategoryWhere(categoryCol: MySqlColumn, categoryIds?: number[]) {
  if (categoryIds == null) return undefined;
  if (categoryIds.length === 0) return sql`0 = 1`;
  if (categoryIds.length === 1) return eq(categoryCol, categoryIds[0]!);
  return inArray(categoryCol, categoryIds);
}

export function publishedWithinWhere(publishedAtCol: MySqlColumn, within?: PublishedWithin) {
  const { from, to } = publishedWithinBounds(within);
  if (from && to) return and(gte(publishedAtCol, from), lte(publishedAtCol, to));
  if (from) return gte(publishedAtCol, from);
  if (to) return lte(publishedAtCol, to);
  return undefined;
}

export function listingVisibilityWhere(publishedAtCol: MySqlColumn, visibilityDays: number, now = new Date()) {
  if (visibilityDays <= 0) return undefined;
  const visibleSince = new Date(now.getTime() - visibilityDays * MS_DAY);
  // NULL publishedAt must stay visible: publishableFeedWhere allows it, and older
  // approve bugs left APPROVED rows without a stamp. Treat null as "still in window".
  return or(isNull(publishedAtCol), gte(publishedAtCol, visibleSince));
}

function parseListingInstant(value: Date | string | null | undefined): Date | null {
  if (value == null || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** End of the public show window. An admin-set `expiresAt` wins over platform days. */
export function listingVisibilityExpiresAt(
  publishedAt: Date | string | null | undefined,
  visibilityDays: number,
  explicitExpiresAt?: Date | string | null,
): Date | null {
  const explicit = parseListingInstant(explicitExpiresAt);
  if (explicit) return explicit;
  if (visibilityDays <= 0 || publishedAt == null) return null;
  const published = parseListingInstant(publishedAt);
  if (!published) return null;
  return new Date(published.getTime() + visibilityDays * MS_DAY);
}

/** True when the listing has passed platform show-time (same rule as public feed). */
export function isListingVisibilityExpired(
  publishedAt: Date | string | null | undefined,
  visibilityDays: number,
  now = new Date(),
  explicitExpiresAt?: Date | string | null,
): boolean {
  const expiresAt = listingVisibilityExpiresAt(publishedAt, visibilityDays, explicitExpiresAt);
  if (!expiresAt) return false;
  // Scheduled (future) publish is not expired yet.
  const published = parseListingInstant(publishedAt);
  if (published && published.getTime() > now.getTime()) return false;
  return now.getTime() > expiresAt.getTime();
}

export function listingVisibilityMeta(
  publishedAt: Date | string | null | undefined,
  visibilityDays: number,
  now = new Date(),
  explicitExpiresAt?: Date | string | null,
) {
  const expiresAt = listingVisibilityExpiresAt(publishedAt, visibilityDays, explicitExpiresAt);
  return {
    isExpired: isListingVisibilityExpired(publishedAt, visibilityDays, now, explicitExpiresAt),
    expiresAt: expiresAt ? expiresAt.toISOString() : null,
  };
}

export function mergeWhere(...parts: (SQL | undefined)[]) {
  return and(...parts.filter(Boolean));
}
