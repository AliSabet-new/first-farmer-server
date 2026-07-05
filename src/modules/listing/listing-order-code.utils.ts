import { like, sql } from "drizzle-orm";

import { classifiedListings, ownerProductRegistrations } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";

export type ListingOrderCodeKind = "OWNER_PRODUCT" | "CLASSIFIED";

const ORDER_CODE_BASE: Record<ListingOrderCodeKind, number> = {
  OWNER_PRODUCT: 30_000_000,
  CLASSIFIED: 40_000_000,
};

const ORDER_CODE_PREFIX: Record<ListingOrderCodeKind, string> = {
  OWNER_PRODUCT: "3",
  CLASSIFIED: "4",
};

const tableByKind = {
  OWNER_PRODUCT: ownerProductRegistrations,
  CLASSIFIED: classifiedListings,
} as const;

export async function allocateListingOrderCode(tx: DbOrTx, kind: ListingOrderCodeKind): Promise<string> {
  const table = tableByKind[kind];
  const prefix = ORDER_CODE_PREFIX[kind];
  const base = ORDER_CODE_BASE[kind];

  const [row] = await tx
    .select({
      maxCode: sql<string | null>`MAX(CAST(${table.orderCode} AS UNSIGNED))`,
    })
    .from(table)
    .where(like(table.orderCode, `${prefix}%`));

  const current = row?.maxCode ? Number(row.maxCode) : base;
  const next = Number.isFinite(current) ? Math.max(current + 1, base + 1) : base + 1;

  return String(next);
}
