import { and, count, desc, eq, inArray } from "drizzle-orm";

import { userSavedItems } from "@/config";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { ErrorDefinitions } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { SAVED_ITEM_SELECT } from "@modules/saved-item/saved-item.constants";
import { assertSaveEntityExists, buildSavedItemLiveWhere } from "@modules/saved-item/saved-item-entity.utils";
import type {
  SaveEntityBodySchemaType,
  SavedItemCheckQuerySchemaType,
  SavedItemMineQuerySchemaType,
} from "@modules/saved-item/saved-item.dto";

export class SavedItemService {
  constructor(private readonly db: DBService) {}

  async check(userId: number, query: SavedItemCheckQuerySchemaType) {
    const { entityType, entityIds } = query;

    const rows = await this.db.instance
      .select({ entityId: userSavedItems.entityId })
      .from(userSavedItems)
      .where(
        and(
          eq(userSavedItems.userId, userId),
          eq(userSavedItems.entityType, entityType),
          inArray(userSavedItems.entityId, entityIds),
        ),
      );

    const savedSet = new Set(rows.map((row) => row.entityId));

    return {
      savedEntityIds: entityIds.filter((id) => savedSet.has(id)),
      savedByEntityId: Object.fromEntries(entityIds.map((id) => [String(id), savedSet.has(id)])),
    };
  }

  async listMine(userId: number, query: SavedItemMineQuerySchemaType) {
    const { page, limit, entityType } = query;
    const offset = page * limit;

    // Only surface bookmarks whose target listing is still live (not expired/deleted).
    const liveWhere = await buildSavedItemLiveWhere(this.db.instance, entityType);
    const where = and(
      eq(userSavedItems.userId, userId),
      entityType ? eq(userSavedItems.entityType, entityType) : undefined,
      liveWhere,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(SAVED_ITEM_SELECT)
        .from(userSavedItems)
        .where(where)
        .orderBy(desc(userSavedItems.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(userSavedItems).where(where),
    ]);

    return { data: rows, pagination: buildPagePagination(page, limit, total) };
  }

  async save(userId: number, data: SaveEntityBodySchemaType) {
    return this.db.instance.transaction(async (tx) => {
      await assertSaveEntityExists(tx, data.entityType, data.entityId);

      const [existing] = await tx
        .select(SAVED_ITEM_SELECT)
        .from(userSavedItems)
        .where(
          and(
            eq(userSavedItems.userId, userId),
            eq(userSavedItems.entityType, data.entityType),
            eq(userSavedItems.entityId, data.entityId),
          ),
        )
        .limit(1);

      if (existing) {
        return { saved: true as const, item: existing };
      }

      const [inserted] = await tx
        .insert(userSavedItems)
        .values({
          userId,
          entityType: data.entityType,
          entityId: data.entityId,
        })
        .$returningId();

      const [row] = await tx
        .select(SAVED_ITEM_SELECT)
        .from(userSavedItems)
        .where(eq(userSavedItems.id, inserted.id))
        .limit(1);

      if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);
      return { saved: true as const, item: row };
    });
  }

  async unsave(userId: number, data: SaveEntityBodySchemaType) {
    await this.db.instance
      .delete(userSavedItems)
      .where(
        and(
          eq(userSavedItems.userId, userId),
          eq(userSavedItems.entityType, data.entityType),
          eq(userSavedItems.entityId, data.entityId),
        ),
      );

    return { saved: false as const };
  }
}

export const savedItemServiceInstance = new SavedItemService(dbServiceInstance);
