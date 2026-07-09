import { and, asc, count, eq, inArray, isNull } from "drizzle-orm";

import { classifiedListingMedia, ownerProductRegistrationMedia } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError } from "@/core";
import { videoServiceInstance } from "@modules/video";

export async function fetchClassifiedCoverMap(tx: DbOrTx, listingIds: number[]) {
  const uniqueIds = [...new Set(listingIds.filter((id) => id > 0))];
  const map = new Map<number, { filePath: string; mediaKind: string }>();
  if (uniqueIds.length === 0) return map;

  const rows = await tx
    .select({
      listingId: classifiedListingMedia.listingId,
      filePath: classifiedListingMedia.filePath,
      mediaKind: classifiedListingMedia.mediaKind,
      sortOrder: classifiedListingMedia.sortOrder,
    })
    .from(classifiedListingMedia)
    .where(and(inArray(classifiedListingMedia.listingId, uniqueIds), isNull(classifiedListingMedia.deletedAt)))
    .orderBy(asc(classifiedListingMedia.sortOrder));

  for (const row of rows) {
    const existing = map.get(row.listingId);
    if (!existing) {
      map.set(row.listingId, { filePath: row.filePath, mediaKind: row.mediaKind });
      continue;
    }

    if (existing.mediaKind !== "IMAGE" && row.mediaKind === "IMAGE") {
      map.set(row.listingId, { filePath: row.filePath, mediaKind: row.mediaKind });
    }
  }

  return map;
}

export async function fetchClassifiedImageCountMap(tx: DbOrTx, listingIds: number[]) {
  const uniqueIds = [...new Set(listingIds.filter((id) => id > 0))];
  const map = new Map<number, number>();
  if (uniqueIds.length === 0) return map;

  const rows = await tx
    .select({
      listingId: classifiedListingMedia.listingId,
      imageCount: count(),
    })
    .from(classifiedListingMedia)
    .where(
      and(
        inArray(classifiedListingMedia.listingId, uniqueIds),
        eq(classifiedListingMedia.mediaKind, "IMAGE"),
        isNull(classifiedListingMedia.deletedAt),
      ),
    )
    .groupBy(classifiedListingMedia.listingId);

  for (const row of rows) {
    map.set(row.listingId, Number(row.imageCount));
  }

  return map;
}

export async function fetchClassifiedHasVideoSet(tx: DbOrTx, listingIds: number[]) {
  const uniqueIds = [...new Set(listingIds.filter((id) => id > 0))];
  const idsWithVideo = new Set<number>();
  if (uniqueIds.length === 0) return idsWithVideo;

  const rows = await tx
    .select({ listingId: classifiedListingMedia.listingId })
    .from(classifiedListingMedia)
    .where(
      and(
        inArray(classifiedListingMedia.listingId, uniqueIds),
        eq(classifiedListingMedia.mediaKind, "VIDEO"),
        isNull(classifiedListingMedia.deletedAt),
      ),
    );

  for (const row of rows) {
    idsWithVideo.add(row.listingId);
  }

  const vodLinked = await videoServiceInstance.fetchLinkedEntityIds("CLASSIFIED", uniqueIds, tx);
  for (const id of vodLinked) {
    idsWithVideo.add(id);
  }

  return idsWithVideo;
}

export async function fetchClassifiedMediaList(tx: DbOrTx, listingId: number) {
  return tx
    .select({
      id: classifiedListingMedia.id,
      filePath: classifiedListingMedia.filePath,
      mediaKind: classifiedListingMedia.mediaKind,
      sortOrder: classifiedListingMedia.sortOrder,
    })
    .from(classifiedListingMedia)
    .where(and(eq(classifiedListingMedia.listingId, listingId), isNull(classifiedListingMedia.deletedAt)))
    .orderBy(asc(classifiedListingMedia.sortOrder));
}

export async function replaceClassifiedMedia(tx: DbOrTx, listingId: number, mediaPaths: string[]) {
  await tx.delete(classifiedListingMedia).where(eq(classifiedListingMedia.listingId, listingId));
  if (mediaPaths.length === 0) return;

  await tx.insert(classifiedListingMedia).values(
    mediaPaths.map((filePath, sortOrder) => ({
      listingId,
      filePath,
      sortOrder,
      mediaKind: "IMAGE" as const,
    })),
  );
}

export async function mergeClassifiedMedia(
  tx: DbOrTx,
  listingId: number,
  keptMediaIds: number[],
  newMediaPaths: string[],
) {
  const existing = await fetchClassifiedMediaList(tx, listingId);
  const images = existing.filter((item) => item.mediaKind === "IMAGE");
  const keptRows = keptMediaIds.map((id) => {
    const row = images.find((item) => item.id === id);
    if (!row) throw new AppError("تصویر انتخاب‌شده معتبر نیست.", 400);
    return row;
  });

  const total = keptRows.length + newMediaPaths.length;
  if (total < 1 || total > 10) {
    throw new AppError("تعداد تصاویر باید بین ۱ تا ۱۰ باشد.", 400);
  }

  const keptSet = new Set(keptMediaIds);
  const idsToDelete = images.map((item) => item.id).filter((id) => !keptSet.has(id));
  if (idsToDelete.length > 0) {
    await tx
      .delete(classifiedListingMedia)
      .where(
        and(
          eq(classifiedListingMedia.listingId, listingId),
          inArray(classifiedListingMedia.id, idsToDelete),
        ),
      );
  }

  for (let index = 0; index < keptRows.length; index += 1) {
    const row = keptRows[index];
    if (!row.id) continue;
    await tx
      .update(classifiedListingMedia)
      .set({ sortOrder: index })
      .where(eq(classifiedListingMedia.id, row.id));
  }

  if (newMediaPaths.length > 0) {
    await tx.insert(classifiedListingMedia).values(
      newMediaPaths.map((filePath, offset) => ({
        listingId,
        filePath,
        sortOrder: keptRows.length + offset,
        mediaKind: "IMAGE" as const,
      })),
    );
  }
}

export async function fetchOwnerProductCoverMap(tx: DbOrTx, registrationIds: number[]) {
  const uniqueIds = [...new Set(registrationIds.filter((id) => id > 0))];
  const map = new Map<number, { filePath: string; mediaKind: string }>();
  if (uniqueIds.length === 0) return map;

  const rows = await tx
    .select({
      registrationId: ownerProductRegistrationMedia.registrationId,
      filePath: ownerProductRegistrationMedia.filePath,
      mediaKind: ownerProductRegistrationMedia.mediaKind,
      sortOrder: ownerProductRegistrationMedia.sortOrder,
    })
    .from(ownerProductRegistrationMedia)
    .where(and(inArray(ownerProductRegistrationMedia.registrationId, uniqueIds), isNull(ownerProductRegistrationMedia.deletedAt)))
    .orderBy(asc(ownerProductRegistrationMedia.sortOrder));

  for (const row of rows) {
    const existing = map.get(row.registrationId);
    if (!existing) {
      map.set(row.registrationId, { filePath: row.filePath, mediaKind: row.mediaKind });
      continue;
    }

    if (existing.mediaKind !== "IMAGE" && row.mediaKind === "IMAGE") {
      map.set(row.registrationId, { filePath: row.filePath, mediaKind: row.mediaKind });
    }
  }

  return map;
}

export async function fetchOwnerProductImageCountMap(tx: DbOrTx, registrationIds: number[]) {
  const uniqueIds = [...new Set(registrationIds.filter((id) => id > 0))];
  const map = new Map<number, number>();
  if (uniqueIds.length === 0) return map;

  const rows = await tx
    .select({
      registrationId: ownerProductRegistrationMedia.registrationId,
      imageCount: count(),
    })
    .from(ownerProductRegistrationMedia)
    .where(
      and(
        inArray(ownerProductRegistrationMedia.registrationId, uniqueIds),
        eq(ownerProductRegistrationMedia.mediaKind, "IMAGE"),
        isNull(ownerProductRegistrationMedia.deletedAt),
      ),
    )
    .groupBy(ownerProductRegistrationMedia.registrationId);

  for (const row of rows) {
    map.set(row.registrationId, Number(row.imageCount));
  }

  return map;
}

export async function fetchOwnerProductHasVideoSet(tx: DbOrTx, registrationIds: number[]) {
  const uniqueIds = [...new Set(registrationIds.filter((id) => id > 0))];
  const idsWithVideo = new Set<number>();
  if (uniqueIds.length === 0) return idsWithVideo;

  const rows = await tx
    .select({ registrationId: ownerProductRegistrationMedia.registrationId })
    .from(ownerProductRegistrationMedia)
    .where(
      and(
        inArray(ownerProductRegistrationMedia.registrationId, uniqueIds),
        eq(ownerProductRegistrationMedia.mediaKind, "VIDEO"),
        isNull(ownerProductRegistrationMedia.deletedAt),
      ),
    );

  for (const row of rows) {
    idsWithVideo.add(row.registrationId);
  }

  const vodLinked = await videoServiceInstance.fetchLinkedEntityIds("OWNER_PRODUCT", uniqueIds, tx);
  for (const id of vodLinked) {
    idsWithVideo.add(id);
  }

  return idsWithVideo;
}

export async function fetchOwnerProductMediaList(tx: DbOrTx, registrationId: number) {
  return tx
    .select({
      id: ownerProductRegistrationMedia.id,
      filePath: ownerProductRegistrationMedia.filePath,
      mediaKind: ownerProductRegistrationMedia.mediaKind,
      sortOrder: ownerProductRegistrationMedia.sortOrder,
    })
    .from(ownerProductRegistrationMedia)
    .where(and(eq(ownerProductRegistrationMedia.registrationId, registrationId), isNull(ownerProductRegistrationMedia.deletedAt)))
    .orderBy(asc(ownerProductRegistrationMedia.sortOrder));
}

export async function replaceOwnerProductMedia(tx: DbOrTx, registrationId: number, mediaPaths: string[]) {
  await tx.delete(ownerProductRegistrationMedia).where(eq(ownerProductRegistrationMedia.registrationId, registrationId));
  if (mediaPaths.length === 0) return;

  await tx.insert(ownerProductRegistrationMedia).values(
    mediaPaths.map((filePath, sortOrder) => ({
      registrationId,
      filePath,
      sortOrder,
      mediaKind: "IMAGE" as const,
    })),
  );
}

export async function mergeOwnerProductMedia(
  tx: DbOrTx,
  registrationId: number,
  keptMediaIds: number[],
  newMediaPaths: string[],
) {
  const existing = await fetchOwnerProductMediaList(tx, registrationId);
  const images = existing.filter((item) => item.mediaKind === "IMAGE");
  const keptRows = keptMediaIds.map((id) => {
    const row = images.find((item) => item.id === id);
    if (!row) throw new AppError("تصویر انتخاب‌شده معتبر نیست.", 400);
    return row;
  });

  const total = keptRows.length + newMediaPaths.length;
  if (total < 1 || total > 10) {
    throw new AppError("تعداد تصاویر باید بین ۱ تا ۱۰ باشد.", 400);
  }

  const keptSet = new Set(keptMediaIds);
  const idsToDelete = images.map((item) => item.id).filter((id) => !keptSet.has(id));
  if (idsToDelete.length > 0) {
    await tx
      .delete(ownerProductRegistrationMedia)
      .where(
        and(
          eq(ownerProductRegistrationMedia.registrationId, registrationId),
          inArray(ownerProductRegistrationMedia.id, idsToDelete),
        ),
      );
  }

  for (let index = 0; index < keptRows.length; index += 1) {
    const row = keptRows[index];
    if (!row.id) continue;
    await tx
      .update(ownerProductRegistrationMedia)
      .set({ sortOrder: index })
      .where(eq(ownerProductRegistrationMedia.id, row.id));
  }

  if (newMediaPaths.length > 0) {
    await tx.insert(ownerProductRegistrationMedia).values(
      newMediaPaths.map((filePath, offset) => ({
        registrationId,
        filePath,
        sortOrder: keptRows.length + offset,
        mediaKind: "IMAGE" as const,
      })),
    );
  }
}
