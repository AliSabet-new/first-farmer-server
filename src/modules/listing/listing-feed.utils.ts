import { and, asc, desc, eq, gte, inArray, isNull, isNotNull, lt, lte, or, sql, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";

import {
  persianLike,
  persianWordSearchWhere,
} from "@/common/utils/persian-search.utils";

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
  archivedAt?: MySqlColumn;
};

export function publishableFeedWhere(cols: PublishableCols, now = new Date()) {
  return and(
    eq(cols.status, "ACTIVE"),
    eq(cols.approvalStatus, "APPROVED"),
    isNull(cols.deletedAt),
    or(isNull(cols.publishedAt), lte(cols.publishedAt, now)),
    ...("archivedAt" in cols && cols.archivedAt ? [isNull(cols.archivedAt)] : []),
  );
}

/** Paid bumps rise in the feed without moving published_at or expires_at. */
export function listingRecencyOrder(
  lastBumpedAt: MySqlColumn,
  publishedAt: MySqlColumn,
  direction: "asc" | "desc" = "desc",
) {
  const recency = sql`COALESCE(${lastBumpedAt}, ${publishedAt})`;
  return direction === "asc" ? asc(recency) : desc(recency);
}

export function listingExpiresAtFromPublish(publishedAt: Date, windowDays: number) {
  return new Date(publishedAt.getTime() + windowDays * MS_DAY);
}

export function listingSearchWhere(titleCol: MySqlColumn, search?: string) {
  const term = search?.trim();
  if (!term) return undefined;
  return persianLike(titleCol, term);
}

/**
 * Match the term as its own word. «جو» hits «فروش جو» and «جو دیم», and skips «بزرجو».
 * Letters and digits (including Persian) stay inside the word; spaces, punctuation, and ZWNJ split words.
 * آ/ا and other Persian letter shapes are folded so variants match.
 */
export function listingWordSearchWhere(titleCol: MySqlColumn, search?: string) {
  return persianWordSearchWhere(titleCol, search);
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

/**
 * Public show window for feeds. Matches `isListingVisibilityExpired`:
 * - admin `expires_at` override wins when set (visible while expires_at >= now)
 * - otherwise `published_at + visibilityDays` (NULL publishedAt stays visible)
 */
export function listingVisibilityWhere(
  publishedAtCol: MySqlColumn,
  visibilityDays: number,
  now = new Date(),
  expiresAtCol?: MySqlColumn,
) {
  const defaultWindow =
    visibilityDays <= 0
      ? undefined
      : (() => {
          const visibleSince = new Date(now.getTime() - visibilityDays * MS_DAY);
          // NULL publishedAt must stay visible: publishableFeedWhere allows it, and older
          // approve bugs left APPROVED rows without a stamp. Treat null as "still in window".
          return or(isNull(publishedAtCol), gte(publishedAtCol, visibleSince));
        })();

  if (!expiresAtCol) return defaultWindow;

  const withoutOverride =
    defaultWindow == null ? isNull(expiresAtCol) : and(isNull(expiresAtCol), defaultWindow);

  // Explicit expires_at wins: visible while expires_at >= now (same as isListingVisibilityExpired).
  return or(gte(expiresAtCol, now), withoutOverride);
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

/** Admin list filter: rows currently past their show window. */
export function listingVisibilityExpiredWhere(
  publishedAtCol: MySqlColumn,
  visibilityDays: number,
  now = new Date(),
  expiresAtCol?: MySqlColumn,
) {
  if (!expiresAtCol) {
    if (visibilityDays <= 0) return undefined;
    const visibleSince = new Date(now.getTime() - visibilityDays * MS_DAY);
    return and(isNotNull(publishedAtCol), lt(publishedAtCol, visibleSince));
  }

  const defaultExpired =
    visibilityDays <= 0
      ? undefined
      : and(
          isNull(expiresAtCol),
          isNotNull(publishedAtCol),
          lt(publishedAtCol, new Date(now.getTime() - visibilityDays * MS_DAY)),
        );

  return or(and(isNotNull(expiresAtCol), lt(expiresAtCol, now)), defaultExpired);
}

export function withAdminListingVisibilityMeta<T extends {
  publishedAt?: Date | string | null;
  expiresAt?: Date | string | null;
}>(
  row: T,
  visibilityDays: number,
  now = new Date(),
) {
  const meta = listingVisibilityMeta(row.publishedAt, visibilityDays, now, row.expiresAt);
  return {
    ...row,
    isExpired: meta.isExpired,
    visibilityExpiresAt: meta.expiresAt,
  };
}

export function mergeWhere(...parts: (SQL | undefined)[]) {
  return and(...parts.filter(Boolean));
}
