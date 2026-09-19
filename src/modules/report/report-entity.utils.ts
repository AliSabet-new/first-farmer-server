import { and, eq, isNull } from "drizzle-orm";

import {
  articles,
  businessProfiles,
  classifiedListings,
  conversationMessages,
  equipmentSupplyRequests,
  feedItems,
  inputsSupplyRequests,
  ownerProductRegistrations,
  productSupplyRequests,
  serviceOfferings,
  serviceProfiles,
  serviceRequests,
  users,
} from "@/config";
import type { REPORT_ENTITY_TYPES } from "@/config/schema/enums";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError } from "@/core";

type ReportEntityType = (typeof REPORT_ENTITY_TYPES)[number];

const OWN_ENTITY_ERROR = "شما نمی‌توانید مورد متعلق به خودتان را گزارش دهید.";

export async function assertReportEntityExists(
  tx: DbOrTx,
  entityType: ReportEntityType,
  entityId: number,
  reporterUserId: number,
) {
  if (entityType === "USER") {
    if (entityId === reporterUserId) {
      throw new AppError("شما نمی‌توانید خودتان را گزارش دهید.", 400);
    }
    const [row] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, entityId), isNull(users.deletedAt)))
      .limit(1);
    if (!row) throw new AppError("مورد گزارش‌شده یافت نشد.", 404);
    return;
  }

  const exists = await (async () => {
    switch (entityType) {
      case "CLASSIFIED": {
        const [row] = await tx
          .select({ id: classifiedListings.id })
          .from(classifiedListings)
          .where(and(eq(classifiedListings.id, entityId), isNull(classifiedListings.deletedAt)))
          .limit(1);
        return !!row;
      }
      case "OWNER_PRODUCT": {
        const [row] = await tx
          .select({ id: ownerProductRegistrations.id })
          .from(ownerProductRegistrations)
          .where(and(eq(ownerProductRegistrations.id, entityId), isNull(ownerProductRegistrations.deletedAt)))
          .limit(1);
        return !!row;
      }
      /** @deprecated Ambiguous — kept only so legacy rows still validate. Prefer CLASSIFIED / OWNER_PRODUCT. */
      case "LISTING": {
        const [classified] = await tx
          .select({ id: classifiedListings.id })
          .from(classifiedListings)
          .where(and(eq(classifiedListings.id, entityId), isNull(classifiedListings.deletedAt)))
          .limit(1);
        if (classified) return true;
        const [ownerProduct] = await tx
          .select({ id: ownerProductRegistrations.id })
          .from(ownerProductRegistrations)
          .where(and(eq(ownerProductRegistrations.id, entityId), isNull(ownerProductRegistrations.deletedAt)))
          .limit(1);
        return !!ownerProduct;
      }
      case "FEED_ITEM": {
        const [row] = await tx
          .select({ id: feedItems.id })
          .from(feedItems)
          .where(and(eq(feedItems.id, entityId), isNull(feedItems.deletedAt)))
          .limit(1);
        return !!row;
      }
      case "ARTICLE": {
        const [row] = await tx
          .select({ id: articles.id })
          .from(articles)
          .where(and(eq(articles.id, entityId), isNull(articles.deletedAt)))
          .limit(1);
        return !!row;
      }
      case "MESSAGE": {
        const [row] = await tx
          .select({ id: conversationMessages.id })
          .from(conversationMessages)
          .where(and(eq(conversationMessages.id, entityId), isNull(conversationMessages.deletedAt)))
          .limit(1);
        return !!row;
      }
      case "BUSINESS": {
        const [row] = await tx
          .select({ id: businessProfiles.id, ownerUserId: businessProfiles.ownerUserId })
          .from(businessProfiles)
          .where(and(eq(businessProfiles.id, entityId), isNull(businessProfiles.deletedAt)))
          .limit(1);
        if (row && row.ownerUserId === reporterUserId) {
          throw new AppError(OWN_ENTITY_ERROR, 400);
        }
        return !!row;
      }
      case "SERVICE_PROFILE": {
        const [row] = await tx
          .select({ id: serviceProfiles.id, ownerUserId: serviceProfiles.ownerUserId })
          .from(serviceProfiles)
          .where(and(eq(serviceProfiles.id, entityId), isNull(serviceProfiles.deletedAt)))
          .limit(1);
        if (row && row.ownerUserId === reporterUserId) {
          throw new AppError(OWN_ENTITY_ERROR, 400);
        }
        return !!row;
      }
      case "PRODUCT_SUPPLY_REQUEST": {
        const [row] = await tx
          .select({
            id: productSupplyRequests.id,
            requesterUserId: productSupplyRequests.requesterUserId,
          })
          .from(productSupplyRequests)
          .where(and(eq(productSupplyRequests.id, entityId), isNull(productSupplyRequests.deletedAt)))
          .limit(1);
        if (row && row.requesterUserId === reporterUserId) {
          throw new AppError(OWN_ENTITY_ERROR, 400);
        }
        return !!row;
      }
      case "INPUTS_SUPPLY_REQUEST": {
        const [row] = await tx
          .select({
            id: inputsSupplyRequests.id,
            requesterUserId: inputsSupplyRequests.requesterUserId,
          })
          .from(inputsSupplyRequests)
          .where(and(eq(inputsSupplyRequests.id, entityId), isNull(inputsSupplyRequests.deletedAt)))
          .limit(1);
        if (row && row.requesterUserId === reporterUserId) {
          throw new AppError(OWN_ENTITY_ERROR, 400);
        }
        return !!row;
      }
      case "EQUIPMENT_SUPPLY_REQUEST": {
        const [row] = await tx
          .select({
            id: equipmentSupplyRequests.id,
            requesterUserId: equipmentSupplyRequests.requesterUserId,
          })
          .from(equipmentSupplyRequests)
          .where(
            and(eq(equipmentSupplyRequests.id, entityId), isNull(equipmentSupplyRequests.deletedAt)),
          )
          .limit(1);
        if (row && row.requesterUserId === reporterUserId) {
          throw new AppError(OWN_ENTITY_ERROR, 400);
        }
        return !!row;
      }
      case "SERVICE_REQUEST": {
        const [row] = await tx
          .select({
            id: serviceRequests.id,
            requesterUserId: serviceRequests.requesterUserId,
          })
          .from(serviceRequests)
          .where(and(eq(serviceRequests.id, entityId), isNull(serviceRequests.deletedAt)))
          .limit(1);
        if (row && row.requesterUserId === reporterUserId) {
          throw new AppError(OWN_ENTITY_ERROR, 400);
        }
        return !!row;
      }
      case "SERVICE_OFFERING": {
        const [row] = await tx
          .select({ id: serviceOfferings.id })
          .from(serviceOfferings)
          .where(and(eq(serviceOfferings.id, entityId), isNull(serviceOfferings.deletedAt)))
          .limit(1);
        return !!row;
      }
      case "MEDIA_ASSET":
      case "REVIEW":
      default:
        return false;
    }
  })();

  if (!exists) throw new AppError("مورد گزارش‌شده یافت نشد.", 404);
}
