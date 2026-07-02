import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { eventMedia } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";

export async function fetchEventCoverMap(tx: DbOrTx, eventIds: number[]) {
  const uniqueIds = [...new Set(eventIds.filter((id) => id > 0))];
  const map = new Map<number, { filePath: string; mediaKind: string }>();
  if (uniqueIds.length === 0) return map;

  const rows = await tx
    .select({
      eventId: eventMedia.eventId,
      filePath: eventMedia.filePath,
      mediaKind: eventMedia.mediaKind,
      sortOrder: eventMedia.sortOrder,
    })
    .from(eventMedia)
    .where(and(inArray(eventMedia.eventId, uniqueIds), isNull(eventMedia.deletedAt)))
    .orderBy(asc(eventMedia.sortOrder));

  for (const row of rows) {
    if (!map.has(row.eventId)) {
      map.set(row.eventId, { filePath: row.filePath, mediaKind: row.mediaKind });
    }
  }

  return map;
}

export async function fetchEventMediaList(tx: DbOrTx, eventId: number) {
  return tx
    .select({
      id: eventMedia.id,
      filePath: eventMedia.filePath,
      mediaKind: eventMedia.mediaKind,
      sortOrder: eventMedia.sortOrder,
    })
    .from(eventMedia)
    .where(and(eq(eventMedia.eventId, eventId), isNull(eventMedia.deletedAt)))
    .orderBy(asc(eventMedia.sortOrder));
}

export async function appendEventMedia(tx: DbOrTx, eventId: number, mediaPaths: string[], startOrder = 0) {
  if (mediaPaths.length === 0) return;

  await tx.insert(eventMedia).values(
    mediaPaths.map((filePath, index) => ({
      eventId,
      filePath,
      sortOrder: startOrder + index,
      mediaKind: "IMAGE" as const,
    })),
  );
}

export async function countEventMedia(tx: DbOrTx, eventId: number) {
  const rows = await tx
    .select({ id: eventMedia.id })
    .from(eventMedia)
    .where(and(eq(eventMedia.eventId, eventId), isNull(eventMedia.deletedAt)));

  return rows.length;
}
