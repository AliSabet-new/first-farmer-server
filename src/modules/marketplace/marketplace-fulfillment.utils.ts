import { and, eq, inArray, sql } from "drizzle-orm";

import { marketplaceProposals } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";

export function computeRemainingMarketplaceQuantity(
  totalQuantity: number | string | null | undefined,
  acceptedQuantity: number,
) {
  return Math.max(0, Number(totalQuantity ?? 0) - acceptedQuantity);
}

export function resolveProposalFillQuantity(
  availableQty: number | string | null | undefined,
  requestQuantity: number | string | null | undefined,
) {
  if (availableQty != null && Number(availableQty) > 0) return Number(availableQty);
  return Number(requestQuantity ?? 0);
}

export async function fetchAcceptedMarketplaceQuantitiesByRequestId(tx: DbOrTx, requestIds: number[]) {
  const map = new Map<number, number>();
  if (requestIds.length === 0) return map;

  const rows = await tx
    .select({
      requestId: marketplaceProposals.requestId,
      total: sql<string>`COALESCE(SUM(${marketplaceProposals.availableQty}), 0)`,
    })
    .from(marketplaceProposals)
    .where(
      and(
        inArray(marketplaceProposals.requestId, requestIds),
        eq(marketplaceProposals.status, "ACCEPTED"),
      ),
    )
    .groupBy(marketplaceProposals.requestId);

  for (const row of rows) {
    map.set(row.requestId, Number(row.total ?? 0));
  }

  return map;
}

export async function getAcceptedMarketplaceQuantity(tx: DbOrTx, requestId: number) {
  const map = await fetchAcceptedMarketplaceQuantitiesByRequestId(tx, [requestId]);
  return map.get(requestId) ?? 0;
}
