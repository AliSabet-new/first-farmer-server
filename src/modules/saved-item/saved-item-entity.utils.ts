import { and, eq, exists, isNull, ne, or, type SQL } from "drizzle-orm";

import {
  articles,
  classifiedListings,
  equipmentServiceRequests,
  feedItems,
  ownerProductRegistrations,
  userSavedItems,
} from "@/config";
import type { SAVE_ENTITY_TYPES } from "@/config/schema/enums";
import type { DbOrTx } from "@/common/types/db.types";
import { publishableArticleWhere } from "@modules/article/article-feed.utils";
import { listingVisibilityWhere, publishableFeedWhere } from "@modules/listing/listing-feed.utils";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { AppError } from "@/core";

type SaveEntityType = (typeof SAVE_ENTITY_TYPES)[number];

type ListingExpiry = { classifiedVisibilityDays: number; ownerProductVisibilityDays: number };

/**
 * Correlated `EXISTS` condition that is true only while the saved entity is still
 * live (publishable + within its visibility window). Used to hide/skip bookmarks
 * whose target listing has expired or been deleted, without removing the save row.
 */
function savedEntityExistsFor(
  db: DbOrTx,
  entityType: SaveEntityType,
  expiry: ListingExpiry,
  now = new Date(),
): SQL {
  switch (entityType) {
    case "CLASSIFIED":
      return exists(
        db
          .select({ id: classifiedListings.id })
          .from(classifiedListings)
          .where(
            and(
              eq(classifiedListings.id, userSavedItems.entityId),
              publishableFeedWhere(classifiedListings),
              listingVisibilityWhere(classifiedListings.publishedAt, expiry.classifiedVisibilityDays, now),
            ),
          ),
      );
    case "OWNER_PRODUCT":
      return exists(
        db
          .select({ id: ownerProductRegistrations.id })
          .from(ownerProductRegistrations)
          .where(
            and(
              eq(ownerProductRegistrations.id, userSavedItems.entityId),
              publishableFeedWhere(ownerProductRegistrations),
              listingVisibilityWhere(ownerProductRegistrations.publishedAt, expiry.ownerProductVisibilityDays, now),
            ),
          ),
      );
    case "FEED_ITEM":
      return exists(
        db
          .select({ id: feedItems.id })
          .from(feedItems)
          .where(
            and(
              eq(feedItems.id, userSavedItems.entityId),
              publishableFeedWhere(feedItems),
              isNull(feedItems.deletedAt),
            ),
          ),
      );
    case "ARTICLE":
      return exists(
        db
          .select({ id: articles.id })
          .from(articles)
          .where(
            and(
              eq(articles.id, userSavedItems.entityId),
              publishableArticleWhere(articles),
              isNull(articles.deletedAt),
            ),
          ),
      );
    case "SERVICE_REQUEST":
      return exists(
        db
          .select({ id: equipmentServiceRequests.id })
          .from(equipmentServiceRequests)
          .where(
            and(
              eq(equipmentServiceRequests.id, userSavedItems.entityId),
              isNull(equipmentServiceRequests.deletedAt),
              ne(equipmentServiceRequests.status, "CANCELLED"),
            ),
          ),
      );
  }
}

const ALL_SAVE_ENTITY_TYPES: SaveEntityType[] = [
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "FEED_ITEM",
  "ARTICLE",
  "SERVICE_REQUEST",
];

/**
 * Builds a WHERE clause that keeps only saved rows whose target entity is still live.
 * Pass a specific `entityType` to scope to one table, or omit it to cover every type
 * (matched against `userSavedItems.entityType`).
 */
export async function buildSavedItemLiveWhere(
  db: DbOrTx,
  entityType?: SaveEntityType,
  now = new Date(),
): Promise<SQL | undefined> {
  const settings = await platformSettingsServiceInstance.get("listing_expiry");
  const expiry: ListingExpiry = {
    classifiedVisibilityDays: settings.classifiedVisibilityDays,
    ownerProductVisibilityDays: settings.ownerProductVisibilityDays,
  };

  if (entityType) {
    return savedEntityExistsFor(db, entityType, expiry, now);
  }

  return or(
    ...ALL_SAVE_ENTITY_TYPES.map((type) =>
      and(eq(userSavedItems.entityType, type), savedEntityExistsFor(db, type, expiry, now)),
    ),
  );
}

export async function assertSaveEntityExists(tx: DbOrTx, entityType: SaveEntityType, entityId: number) {
  const expiry = await platformSettingsServiceInstance.get("listing_expiry");

  const exists = await (async () => {
    switch (entityType) {
      case "CLASSIFIED": {
        const [row] = await tx
          .select({ id: classifiedListings.id })
          .from(classifiedListings)
          .where(
            and(
              eq(classifiedListings.id, entityId),
              publishableFeedWhere(classifiedListings),
              listingVisibilityWhere(classifiedListings.publishedAt, expiry.classifiedVisibilityDays),
            ),
          )
          .limit(1);
        return !!row;
      }
      case "OWNER_PRODUCT": {
        const [row] = await tx
          .select({ id: ownerProductRegistrations.id })
          .from(ownerProductRegistrations)
          .where(
            and(
              eq(ownerProductRegistrations.id, entityId),
              publishableFeedWhere(ownerProductRegistrations),
              listingVisibilityWhere(ownerProductRegistrations.publishedAt, expiry.ownerProductVisibilityDays),
            ),
          )
          .limit(1);
        return !!row;
      }
      case "FEED_ITEM": {
        const [row] = await tx
          .select({ id: feedItems.id })
          .from(feedItems)
          .where(and(eq(feedItems.id, entityId), publishableFeedWhere(feedItems), isNull(feedItems.deletedAt)))
          .limit(1);
        return !!row;
      }
      case "ARTICLE": {
        const [row] = await tx
          .select({ id: articles.id })
          .from(articles)
          .where(and(eq(articles.id, entityId), publishableArticleWhere(articles), isNull(articles.deletedAt)))
          .limit(1);
        return !!row;
      }
      case "SERVICE_REQUEST": {
        const [row] = await tx
          .select({ id: equipmentServiceRequests.id })
          .from(equipmentServiceRequests)
          .where(
            and(
              eq(equipmentServiceRequests.id, entityId),
              isNull(equipmentServiceRequests.deletedAt),
              ne(equipmentServiceRequests.status, "CANCELLED"),
            ),
          )
          .limit(1);
        return !!row;
      }
      default:
        return false;
    }
  })();

  if (!exists) throw new AppError("مورد موردنظر یافت نشد.", 404);
}
