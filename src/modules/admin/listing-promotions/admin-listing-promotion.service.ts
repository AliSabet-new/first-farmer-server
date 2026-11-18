import { and, count, desc, eq, gte, like, lte, or, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";

import { persianContainsWhere, persianLike } from "@/common/utils/persian-search.utils";
import { listingPromotionRecords, users } from "@/config";
import { AppError, DBService, dbServiceInstance } from "@/core";
import { AdminUtils } from "@modules/admin/admin.utils";
import type { AdminListingPromotionRecordsQueryType } from "@modules/admin/listing-promotions/admin-listing-promotion.dto";

const owner = users;
const actor = alias(users, "promotion_actor_users");

const money = (value: unknown) => {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
};

export class AdminListingPromotionService {
  constructor(private readonly db: DBService) {}

  async listRecords(query: AdminListingPromotionRecordsQueryType) {
    const search = query.search?.trim();
    const filters = [
      query.source ? eq(listingPromotionRecords.source, query.source) : undefined,
      query.promotionType ? eq(listingPromotionRecords.promotionType, query.promotionType) : undefined,
      query.entityType ? eq(listingPromotionRecords.entityType, query.entityType) : undefined,
      query.from ? gte(listingPromotionRecords.createdAt, query.from) : undefined,
      query.to ? lte(listingPromotionRecords.createdAt, query.to) : undefined,
      search
        ? or(
            like(owner.phone, `%${search}%`),
            persianContainsWhere([owner.firstName, owner.lastName], search),
            persianLike(listingPromotionRecords.promotionStyleBadge, search),
          )
        : undefined,
    ].filter(Boolean) as SQL[];
    const where = filters.length ? and(...filters) : undefined;

    const selectShape = {
      id: listingPromotionRecords.id,
      userId: listingPromotionRecords.userId,
      actorUserId: listingPromotionRecords.actorUserId,
      entityType: listingPromotionRecords.entityType,
      listingId: listingPromotionRecords.listingId,
      promotionType: listingPromotionRecords.promotionType,
      source: listingPromotionRecords.source,
      amount: listingPromotionRecords.amount,
      specialSaleDays: listingPromotionRecords.specialSaleDays,
      promotionTier: listingPromotionRecords.promotionTier,
      promotionUntil: listingPromotionRecords.promotionUntil,
      promotionDiscountPercent: listingPromotionRecords.promotionDiscountPercent,
      promotionStyleBadge: listingPromotionRecords.promotionStyleBadge,
      previousTier: listingPromotionRecords.previousTier,
      previousUntil: listingPromotionRecords.previousUntil,
      createdAt: listingPromotionRecords.createdAt,
      userPhone: owner.phone,
      userFirstName: owner.firstName,
      userLastName: owner.lastName,
      actorPhone: actor.phone,
      actorFirstName: actor.firstName,
      actorLastName: actor.lastName,
    };

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(selectShape)
        .from(listingPromotionRecords)
        .innerJoin(owner, eq(owner.id, listingPromotionRecords.userId))
        .leftJoin(actor, eq(actor.id, listingPromotionRecords.actorUserId))
        .where(where)
        .orderBy(desc(listingPromotionRecords.createdAt))
        .limit(query.limit)
        .offset(query.page * query.limit),
      this.db.instance
        .select({ total: count() })
        .from(listingPromotionRecords)
        .innerJoin(owner, eq(owner.id, listingPromotionRecords.userId))
        .leftJoin(actor, eq(actor.id, listingPromotionRecords.actorUserId))
        .where(where),
    ]);

    return {
      data: data.map((row) => this.serialize(row)),
      pagination: AdminUtils.buildPagination(query.page, query.limit, total),
    };
  }

  async getRecord(id: number) {
    const [row] = await this.db.instance
      .select({
        id: listingPromotionRecords.id,
        userId: listingPromotionRecords.userId,
        actorUserId: listingPromotionRecords.actorUserId,
        entityType: listingPromotionRecords.entityType,
        listingId: listingPromotionRecords.listingId,
        promotionType: listingPromotionRecords.promotionType,
        source: listingPromotionRecords.source,
        amount: listingPromotionRecords.amount,
        specialSaleDays: listingPromotionRecords.specialSaleDays,
        promotionTier: listingPromotionRecords.promotionTier,
        promotionUntil: listingPromotionRecords.promotionUntil,
        promotionDiscountPercent: listingPromotionRecords.promotionDiscountPercent,
        promotionStyleBadge: listingPromotionRecords.promotionStyleBadge,
        previousTier: listingPromotionRecords.previousTier,
        previousUntil: listingPromotionRecords.previousUntil,
        createdAt: listingPromotionRecords.createdAt,
        userPhone: owner.phone,
        userFirstName: owner.firstName,
        userLastName: owner.lastName,
        actorPhone: actor.phone,
        actorFirstName: actor.firstName,
        actorLastName: actor.lastName,
      })
      .from(listingPromotionRecords)
      .innerJoin(owner, eq(owner.id, listingPromotionRecords.userId))
      .leftJoin(actor, eq(actor.id, listingPromotionRecords.actorUserId))
      .where(eq(listingPromotionRecords.id, id))
      .limit(1);

    if (!row) throw new AppError("رکورد ارتقاء یافت نشد.", 404);
    return this.serialize(row);
  }

  private serialize(row: {
    id: number;
    userId: number;
    actorUserId: number | null;
    entityType: string;
    listingId: number;
    promotionType: string | null;
    source: string;
    amount: string | null;
    specialSaleDays: number | null;
    promotionTier: number;
    promotionUntil: Date | null;
    promotionDiscountPercent: string | null;
    promotionStyleBadge: string | null;
    previousTier: number | null;
    previousUntil: Date | null;
    createdAt: Date;
    userPhone: string;
    userFirstName: string | null;
    userLastName: string | null;
    actorPhone: string | null;
    actorFirstName: string | null;
    actorLastName: string | null;
  }) {
    return {
      ...row,
      amount: money(row.amount),
      promotionDiscountPercent:
        row.promotionDiscountPercent == null ? null : Number(row.promotionDiscountPercent),
      promotionUntil: row.promotionUntil?.toISOString?.() ?? row.promotionUntil,
      previousUntil: row.previousUntil?.toISOString?.() ?? row.previousUntil,
      createdAt: row.createdAt?.toISOString?.() ?? row.createdAt,
    };
  }
}

export const adminListingPromotionServiceInstance = new AdminListingPromotionService(dbServiceInstance);
