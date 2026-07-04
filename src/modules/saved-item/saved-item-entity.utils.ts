import { and, eq, isNull, ne } from "drizzle-orm";

import {
  articles,
  classifiedListings,
  equipmentServiceRequests,
  feedItems,
  ownerProductRegistrations,
} from "@/config";
import type { SAVE_ENTITY_TYPES } from "@/config/schema/enums";
import type { DbOrTx } from "@/common/types/db.types";
import { publishableArticleWhere } from "@modules/article/article-feed.utils";
import { listingVisibilityWhere, publishableFeedWhere } from "@modules/listing/listing-feed.utils";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { AppError } from "@/core";

type SaveEntityType = (typeof SAVE_ENTITY_TYPES)[number];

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
