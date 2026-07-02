import { sql } from "drizzle-orm";
import { bigint, date, index, int, timestamp } from "drizzle-orm/mysql-core";
import type { AnyMySqlColumn } from "drizzle-orm/mysql-core";

export const createdAtCol = () =>
  timestamp("created_at", { fsp: 3, mode: "date" })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`);

export const updatedAtCol = () =>
  timestamp("updated_at", { fsp: 3, mode: "date" })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`)
    .$onUpdate(() => new Date());

export const timestamps = () => ({
  createdAt: createdAtCol(),
  updatedAt: updatedAtCol(),
  deletedAt: timestamp("deleted_at", { fsp: 3, mode: "date" }),
});

export const bigPk = () => bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey();
export const intPk = () => int("id", { unsigned: true }).autoincrement().primaryKey();

/** Standard soft-delete aware listing feed index. */
export const publishableFeedIndexes = (
  tableName: string,
  cols: {
    status: AnyMySqlColumn;
    approvalStatus: AnyMySqlColumn;
    deletedAt: AnyMySqlColumn;
    publishedAt: AnyMySqlColumn;
  },
) => [
  index(`ix_${tableName}_publishable_feed`).on(cols.status, cols.approvalStatus, cols.deletedAt, cols.publishedAt),
];

/** High-volume append-only tables: date bucket for retention / future partitioning. */
export const eventDateCol = () => date("event_date").notNull();
