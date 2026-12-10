import { and, desc, eq, inArray, isNull, lt, ne, or, type SQL } from "drizzle-orm";
import type { AnyMySqlColumn } from "drizzle-orm/mysql-core";
import type { MySql2Database } from "drizzle-orm/mysql2";

import { persianLike } from "@/common/utils/persian-search.utils";
import { categories, classifiedListings, ownerProductRegistrations, users } from "@/config/schema/tables";

import {
  EXCLUDED_APPROVAL_STATUS,
  EXPORT_BATCH_SIZE,
  type ExportCursor,
  type ExportSourceRow,
} from "@modules/admin/category-export/category-export.rules";

/** Queries pass tables explicitly, so the schema generic is unused. */
export type ExportDatabase = MySql2Database<Record<string, never>>;

/**
 * Account phone only (`users.phone` via `user_id`).
 * `classified_listings.contact_phone` and `owner_product_registrations.phone`
 * are separate contact fields and are not selected.
 * Rejected approvals and soft-deleted rows are excluded.
 * `status` and `expires_at` are selected for the sheet, never used as filters.
 */
const classifiedColumns = {
  id: classifiedListings.id,
  userId: classifiedListings.userId,
  title: classifiedListings.title,
  userPhone: users.phone,
  categoryName: categories.name,
  status: classifiedListings.status,
  approvalStatus: classifiedListings.approvalStatus,
  deletedAt: classifiedListings.deletedAt,
  expiresAt: classifiedListings.expiresAt,
  publishedAt: classifiedListings.publishedAt,
  createdAt: classifiedListings.createdAt,
};

const productColumns = {
  id: ownerProductRegistrations.id,
  userId: ownerProductRegistrations.userId,
  title: ownerProductRegistrations.title,
  userPhone: users.phone,
  categoryName: categories.name,
  status: ownerProductRegistrations.status,
  approvalStatus: ownerProductRegistrations.approvalStatus,
  deletedAt: ownerProductRegistrations.deletedAt,
  expiresAt: ownerProductRegistrations.expiresAt,
  publishedAt: ownerProductRegistrations.publishedAt,
  createdAt: ownerProductRegistrations.createdAt,
};

function listingWhere(
  categoryId: AnyMySqlColumn,
  deletedAt: AnyMySqlColumn,
  approvalStatus: AnyMySqlColumn,
  title: AnyMySqlColumn,
  categoryIds: number[],
  titleSearch: string | undefined,
) {
  const needle = titleSearch?.trim();
  return and(
    inArray(categoryId, categoryIds),
    isNull(deletedAt),
    ne(approvalStatus, EXCLUDED_APPROVAL_STATUS),
    needle ? persianLike(title, needle) : undefined,
  );
}

function olderThan(createdAt: AnyMySqlColumn, id: AnyMySqlColumn, cursor: ExportCursor): SQL {
  return or(lt(createdAt, cursor.createdAt), and(eq(createdAt, cursor.createdAt), lt(id, cursor.id)))!;
}

export function classifiedExportQuery(
  database: ExportDatabase,
  categoryIds: number[],
  cursor: ExportCursor | null,
  titleSearch?: string,
) {
  const where = listingWhere(
    classifiedListings.categoryId,
    classifiedListings.deletedAt,
    classifiedListings.approvalStatus,
    classifiedListings.title,
    categoryIds,
    titleSearch,
  );

  return database
    .select(classifiedColumns)
    .from(classifiedListings)
    .leftJoin(users, eq(classifiedListings.userId, users.id))
    .leftJoin(categories, eq(classifiedListings.categoryId, categories.id))
    .where(cursor ? and(where, olderThan(classifiedListings.createdAt, classifiedListings.id, cursor)) : where)
    .orderBy(desc(classifiedListings.createdAt), desc(classifiedListings.id))
    .limit(EXPORT_BATCH_SIZE);
}

export function productExportQuery(
  database: ExportDatabase,
  categoryIds: number[],
  cursor: ExportCursor | null,
  titleSearch?: string,
) {
  const where = listingWhere(
    ownerProductRegistrations.categoryId,
    ownerProductRegistrations.deletedAt,
    ownerProductRegistrations.approvalStatus,
    ownerProductRegistrations.title,
    categoryIds,
    titleSearch,
  );

  return database
    .select(productColumns)
    .from(ownerProductRegistrations)
    .leftJoin(users, eq(ownerProductRegistrations.userId, users.id))
    .leftJoin(categories, eq(ownerProductRegistrations.categoryId, categories.id))
    .where(cursor ? and(where, olderThan(ownerProductRegistrations.createdAt, ownerProductRegistrations.id, cursor)) : where)
    .orderBy(desc(ownerProductRegistrations.createdAt), desc(ownerProductRegistrations.id))
    .limit(EXPORT_BATCH_SIZE);
}

export type ClassifiedExportQueryRow = ExportSourceRow;
export type ProductExportQueryRow = ExportSourceRow;
