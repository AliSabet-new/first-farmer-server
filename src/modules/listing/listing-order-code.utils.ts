import { and, sql } from "drizzle-orm";

import { classifiedListings, ownerProductRegistrations } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";

export type ListingOrderCodeKind = "OWNER_PRODUCT" | "CLASSIFIED";

/**
 * Historic 8-digit bands (legacy + early app):
 * - products: 30_000_000 … 39_999_999
 * - ads:      40_000_000 … 49_999_999
 *
 * Production already sits near the top of those bands. When a band is full we
 * continue in the next decade (300M…, 3B…, …) so codes stay unique and fit in
 * `varchar(20)`. Do **not** use `LIKE '3%'` / `LIKE '4%'` — crossing into
 * 40M / 50M makes the next MAX miss the last insert and collide forever.
 */
const ORDER_CODE_BASE: Record<ListingOrderCodeKind, number> = {
  OWNER_PRODUCT: 30_000_000,
  CLASSIFIED: 40_000_000,
};

/** Must match DB column `order_code` varchar length. */
const ORDER_CODE_MAX_LEN = 20;

const tableByKind = {
  OWNER_PRODUCT: ownerProductRegistrations,
  CLASSIFIED: classifiedListings,
} as const;

type OrderCodeBand = { min: number; maxExclusive: number };

/** Growing bands: [base, base+10M), [base*10, base*10+100M), … within varchar(20). */
export function listingOrderCodeBands(base: number): OrderCodeBand[] {
  const bands: OrderCodeBand[] = [];
  let min = base;
  let width = 10_000_000;

  while (String(min).length <= ORDER_CODE_MAX_LEN) {
    const maxExclusive = min + width;
    const last = maxExclusive - 1;
    if (String(last).length > ORDER_CODE_MAX_LEN) break;
    bands.push({ min, maxExclusive });
    min *= 10;
    width *= 10;
  }

  return bands;
}

export async function allocateListingOrderCode(tx: DbOrTx, kind: ListingOrderCodeKind): Promise<string> {
  const table = tableByKind[kind];
  const bands = listingOrderCodeBands(ORDER_CODE_BASE[kind]);

  for (const band of bands) {
    const [row] = await tx
      .select({
        maxCode: sql<string | null>`MAX(CAST(${table.orderCode} AS UNSIGNED))`,
      })
      .from(table)
      .where(
        and(
          sql`CAST(${table.orderCode} AS UNSIGNED) >= ${band.min}`,
          sql`CAST(${table.orderCode} AS UNSIGNED) < ${band.maxExclusive}`,
        ),
      );

    const current = row?.maxCode != null ? Number(row.maxCode) : NaN;
    const next =
      Number.isFinite(current) && current >= band.min
        ? current + 1
        : band.min + 1;

    if (next < band.maxExclusive) {
      return String(next);
    }
  }

  throw new Error(`ظرفیت کد سفارش برای ${kind} تکمیل شده است.`);
}
