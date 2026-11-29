import { createError, Errors } from "@/common";
import { APPROVAL_STATUSES, STATUSES } from "@/config/schema/enums";
import { isListingVisibilityExpired } from "@modules/listing/listing-feed.utils";

/** Rows per SELECT. Keyset pagination keeps large categories off a single query. */
export const EXPORT_BATCH_SIZE = 500;

export const EXCLUDED_APPROVAL_STATUS = "REJECTED" satisfies (typeof APPROVAL_STATUSES)[number];

export type ListingVisibilityStatus = (typeof STATUSES)[number];
export type ListingApprovalStatus = (typeof APPROVAL_STATUSES)[number];
export type ExportRecordType = "AD" | "PRODUCT";

export type ExportCursor = {
  createdAt: Date;
  id: number;
};

export type ExportRow = {
  recordType: ExportRecordType;
  recordId: number;
  userId: number;
  title: string;
  phone: string | null;
  categoryName: string;
  statusLabel: string;
  createdAt: Date;
};

export type ExportSourceRow = {
  id: number;
  userId: number;
  title: string | null;
  userPhone: string | null;
  categoryName: string | null;
  status: ListingVisibilityStatus;
  approvalStatus: ListingApprovalStatus;
  deletedAt: Date | null;
  expiresAt: Date | null;
  publishedAt: Date | null;
  createdAt: Date;
};

const VISIBILITY_LABEL: Record<ListingVisibilityStatus, string> = {
  ACTIVE: "فعال",
  INACTIVE: "غیرفعال",
};

const APPROVAL_LABEL = {
  APPROVED: "تأییدشده",
  PENDING: "در انتظار تأیید",
} as const;

const TEHRAN = "Asia/Tehran";

/**
 * Soft-deleted rows and rejected approvals stay out.
 * ACTIVE, INACTIVE, PENDING, APPROVED, and expired windows stay in.
 * `expiresAt` and `status` are intentionally not part of this decision.
 */
export function isExportableListing(row: {
  approvalStatus: ListingApprovalStatus;
  deletedAt: Date | null;
}): boolean {
  return row.deletedAt == null && row.approvalStatus !== EXCLUDED_APPROVAL_STATUS;
}

export function formatRecordStatus(input: {
  status: ListingVisibilityStatus;
  approvalStatus: Exclude<ListingApprovalStatus, "REJECTED">;
  expiresAt: Date | null;
  publishedAt?: Date | null;
  visibilityDays?: number;
  now?: Date;
}): string {
  const now = input.now ?? new Date();
  const parts = [VISIBILITY_LABEL[input.status], APPROVAL_LABEL[input.approvalStatus]];
  const expired =
    input.visibilityDays == null
      ? input.expiresAt != null && input.expiresAt.getTime() <= now.getTime()
      : isListingVisibilityExpired(input.publishedAt, input.visibilityDays, now, input.expiresAt);
  if (expired) parts.push("منقضی‌شده");
  return parts.join(" / ");
}

/** Blank account phones stay empty. Nothing is inferred from listing contact fields. */
export function normalizeAccountPhone(phone: string | null | undefined): string | null {
  if (phone == null) return null;
  const trimmed = phone.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toExportRow(
  source: ExportSourceRow,
  recordType: ExportRecordType,
  now?: Date,
  visibilityDays?: number,
): ExportRow | null {
  if (!isExportableListing(source) || source.approvalStatus === "REJECTED") return null;

  return {
    recordType,
    recordId: source.id,
    userId: source.userId,
    title: source.title?.trim() ?? "",
    phone: normalizeAccountPhone(source.userPhone),
    categoryName: source.categoryName?.trim() ?? "",
    statusLabel: formatRecordStatus({
      status: source.status,
      approvalStatus: source.approvalStatus,
      expiresAt: source.expiresAt,
      publishedAt: source.publishedAt,
      visibilityDays,
      now,
    }),
    createdAt: source.createdAt,
  };
}

export function dedupeExportRows(rows: readonly ExportRow[]): ExportRow[] {
  const seen = new Set<string>();
  const unique: ExportRow[] = [];
  for (const row of rows) {
    const key = `${row.recordType}:${row.recordId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }
  return unique;
}

/**
 * Keep only one row per phone number in the final export.
 * Empty phone rows are kept (they do not represent a real number).
 */
export function dedupeExportRowsByPhone(rows: readonly ExportRow[]): ExportRow[] {
  const seenPhones = new Set<string>();
  const unique: ExportRow[] = [];
  for (const row of rows) {
    if (!row.phone) {
      unique.push(row);
      continue;
    }
    const phone = row.phone.trim();
    if (!phone) {
      unique.push(row);
      continue;
    }
    if (seenPhones.has(phone)) continue;
    seenPhones.add(phone);
    unique.push(row);
  }
  return unique;
}

/** Newest `createdAt` first. Same timestamp keeps the higher record id first. */
export function compareExportRows(left: ExportRow, right: ExportRow): number {
  const byDate = right.createdAt.getTime() - left.createdAt.getTime();
  if (byDate !== 0) return byDate;
  return right.recordId - left.recordId;
}

export function prepareExportRows(rows: readonly ExportRow[]): ExportRow[] {
  const byRecord = dedupeExportRows(rows);
  const sorted = [...byRecord].sort(compareExportRows);
  return dedupeExportRowsByPhone(sorted);
}

export function formatExportDate(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TEHRAN,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${read("year")}/${read("month")}/${read("day")} ${read("hour")}:${read("minute")}`;
}

export function formatExportDay(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TEHRAN,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

export function buildExportFilename(slug: string, categoryId: number, now: Date): string {
  const ascii = slug
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const day = formatExportDay(now);
  if (ascii.length === 0) return `category-${categoryId}-export-${day}.xlsx`;
  if (slug.trim().toLowerCase() === ascii) return `${ascii}-export-${day}.xlsx`;
  return `${ascii}-${categoryId}-export-${day}.xlsx`;
}

/**
 * The selected category plus every descendant present in `rows`.
 * An empty family means the tree was not loaded, so only the selected id is used.
 */
export function selectedExportCategoryIds(
  categoryId: number,
  rows: readonly { id: number; parentId: number | null }[] = [],
): number[] {
  if (rows.length === 0) return [categoryId];
  const validIds = new Set(rows.map((row) => row.id));
  if (!validIds.has(categoryId)) return [categoryId];

  const childrenByParent = new Map<number, number[]>();
  for (const row of rows) {
    if (row.parentId == null || !validIds.has(row.parentId)) continue;
    const siblings = childrenByParent.get(row.parentId) ?? [];
    siblings.push(row.id);
    childrenByParent.set(row.parentId, siblings);
  }

  const ids: number[] = [];
  const stack = [categoryId];
  const seen = new Set<number>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    for (const childId of childrenByParent.get(id) ?? []) stack.push(childId);
  }
  return ids;
}

export function requireLiveCategory<T extends { deletedAt: Date | null }>(row: T | undefined): T {
  if (!row || row.deletedAt != null) throw createError(Errors.NotFound);
  return row;
}

export async function collectInBatches<T extends { createdAt: Date; id: number }>(
  load: (cursor: ExportCursor | null) => PromiseLike<readonly T[]> | readonly T[],
): Promise<T[]> {
  const rows: T[] = [];
  let cursor: ExportCursor | null = null;

  for (;;) {
    const loaded = await load(cursor);
    const page: T[] = [...loaded];
    if (page.length === 0) break;

    const last: T = page[page.length - 1]!;
    const repeated =
      cursor != null && cursor.id === last.id && cursor.createdAt.getTime() === last.createdAt.getTime();
    if (repeated) break;

    rows.push(...page);
    if (page.length < EXPORT_BATCH_SIZE) break;
    cursor = { createdAt: last.createdAt, id: last.id };
  }

  return rows;
}
