import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import type { DbOrTx } from "@/common/types/db.types";
import type { inputsSupplyBids, productSupplyBids } from "@/config";

type BidTable = typeof productSupplyBids | typeof inputsSupplyBids;

export function computeRemainingSupplyQuantity(totalQuantity: number | string, acceptedQuantity: number) {
  return Math.max(0, Number(totalQuantity) - acceptedQuantity);
}

export async function fetchAcceptedSupplyQuantitiesByRequestId(
  tx: DbOrTx,
  bids: BidTable,
  requestIds: number[],
) {
  const map = new Map<number, number>();
  if (requestIds.length === 0) return map;

  const rows = await tx
    .select({
      requestId: bids.requestId,
      total: sql<string>`COALESCE(SUM(COALESCE(${bids.availableQty}, 0)), 0)`,
    })
    .from(bids)
    .where(and(inArray(bids.requestId, requestIds), eq(bids.status, "ACCEPTED"), isNull(bids.deletedAt)))
    .groupBy(bids.requestId);

  for (const row of rows) {
    map.set(row.requestId, Number(row.total ?? 0));
  }

  return map;
}

export async function getAcceptedSupplyQuantity(tx: DbOrTx, bids: BidTable, requestId: number) {
  const map = await fetchAcceptedSupplyQuantitiesByRequestId(tx, bids, [requestId]);
  return map.get(requestId) ?? 0;
}
