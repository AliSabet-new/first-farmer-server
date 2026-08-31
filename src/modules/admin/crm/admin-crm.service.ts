import { and, asc, count, desc, eq, gte, inArray, isNull, like, lte, type AnyColumn, type SQL } from "drizzle-orm";
import * as XLSX from "xlsx";

import { classifiedListings, ownerProductRegistrations, users } from "@/config";
import { createError, Errors } from "@/common";
import { toLatinDigits } from "@/common/utils/phone";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { LIST_COLUMNS } from "@modules/admin/users/admin-user.constants";
import type { AdminCrmExportQueryType, AdminCrmListQueryType } from "@modules/admin/crm/admin-crm.dto";

const SORT_MAP = {
  id: users.id,
  createdAt: users.createdAt,
  firstName: users.firstName,
  phone: users.phone,
} as const;

const parseDayStart = (value: string) => {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    const [datePart, timePart] = trimmed.split(/\s+/);
    const [year, month, day] = datePart.split("-").map(Number);
    const [hour, minute, second] = timePart.split(":").map(Number);
    return new Date(year, month - 1, day, hour, minute, second, 0);
  }
  return new Date(`${trimmed.slice(0, 10)}T00:00:00.000`);
};

const parseDayEnd = (value: string) => {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    const [datePart, timePart] = trimmed.split(/\s+/);
    const [year, month, day] = datePart.split("-").map(Number);
    const [hour, minute, second] = timePart.split(":").map(Number);
    return new Date(year, month - 1, day, hour, minute, second, 999);
  }
  return new Date(`${trimmed.slice(0, 10)}T23:59:59.999`);
};

const phonesToXlsxBuffer = (phones: string[]) => {
  const rows = phones.map((phone) => ({ "شماره تماس": phone }));
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: ["شماره تماس"] });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Phone Numbers");
  return Buffer.from(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
};

export class AdminCrmService {
  constructor(private readonly db: DBService) {}

  async list(query: AdminCrmListQueryType) {
    const { page, limit, sortBy, sortOrder } = query;
    const where = this.buildUserFilters(query);
    const orderBy = sortOrder === "asc" ? asc(SORT_MAP[sortBy]) : desc(SORT_MAP[sortBy]);

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(LIST_COLUMNS)
        .from(users)
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(users).where(where),
    ]);

    const userIds = rows.map((row) => row.id);
    const [productsCountByUser, adsCountByUser] = await Promise.all([
      this.countByUser(ownerProductRegistrations, userIds),
      this.countByUser(classifiedListings, userIds),
    ]);

    const data = rows.map((row) => ({
      ...row,
      ownerProductsCount: productsCountByUser.get(row.id) ?? 0,
      classifiedAdsCount: adsCountByUser.get(row.id) ?? 0,
    }));

    const summary = await this.buildSummary(query);

    return {
      data,
      pagination: AdminUtils.buildPagination(page, limit, total),
      summary,
    };
  }

  async findOne(userId: number) {
    const [row] = await this.db.instance
      .select(LIST_COLUMNS)
      .from(users)
      .where(and(eq(users.id, userId), isNull(users.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const [ownerProducts, classifiedAds, productsCountByUser, adsCountByUser] = await Promise.all([
      this.db.instance
        .select({
          id: ownerProductRegistrations.id,
          title: ownerProductRegistrations.title,
          createdAt: ownerProductRegistrations.createdAt,
          status: ownerProductRegistrations.status,
          approvalStatus: ownerProductRegistrations.approvalStatus,
        })
        .from(ownerProductRegistrations)
        .where(and(eq(ownerProductRegistrations.userId, userId), isNull(ownerProductRegistrations.deletedAt)))
        .orderBy(desc(ownerProductRegistrations.createdAt))
        .limit(50),
      this.db.instance
        .select({
          id: classifiedListings.id,
          title: classifiedListings.title,
          createdAt: classifiedListings.createdAt,
          status: classifiedListings.status,
          approvalStatus: classifiedListings.approvalStatus,
        })
        .from(classifiedListings)
        .where(and(eq(classifiedListings.userId, userId), isNull(classifiedListings.deletedAt)))
        .orderBy(desc(classifiedListings.createdAt))
        .limit(50),
      this.countByUser(ownerProductRegistrations, [userId]),
      this.countByUser(classifiedListings, [userId]),
    ]);

    return {
      ...row,
      ownerProductsCount: productsCountByUser.get(userId) ?? 0,
      classifiedAdsCount: adsCountByUser.get(userId) ?? 0,
      ownerProducts,
      classifiedAds,
    };
  }

  async exportUserPhones(query: AdminCrmExportQueryType) {
    const where = this.buildUserFilters(query);
    const orderBy =
      query.sortOrder === "asc" ? asc(SORT_MAP[query.sortBy]) : desc(SORT_MAP[query.sortBy]);

    let dbQuery = this.db.instance
      .select({ phone: users.phone })
      .from(users)
      .where(where)
      .orderBy(orderBy);

    if (query.limit) {
      dbQuery = dbQuery.limit(query.limit) as typeof dbQuery;
    }

    const rows = await dbQuery;
    const phones = [...new Set(rows.map((row) => row.phone).filter(Boolean))];
    return phonesToXlsxBuffer(phones);
  }

  async exportProductOwnerPhones(query: AdminCrmExportQueryType) {
    const phones = await this.fetchDistinctPhonesFromListings(ownerProductRegistrations, query);
    return phonesToXlsxBuffer(phones);
  }

  async exportAdOwnerPhones(query: AdminCrmExportQueryType) {
    const phones = await this.fetchDistinctPhonesFromListings(classifiedListings, query);
    return phonesToXlsxBuffer(phones);
  }

  private async buildSummary(query: Pick<AdminCrmListQueryType, "startDate" | "endDate" | "phone">) {
    const userWhere = this.buildUserFilters(query);
    const productWhere = and(
      isNull(ownerProductRegistrations.deletedAt),
      ...this.listingDateConditions(ownerProductRegistrations.createdAt, query),
    );
    const adWhere = and(
      isNull(classifiedListings.deletedAt),
      ...this.listingDateConditions(classifiedListings.createdAt, query),
    );

    const [[{ usersTotal }], [{ productsTotal }], [{ adsTotal }]] = await Promise.all([
      this.db.instance.select({ usersTotal: count() }).from(users).where(userWhere),
      this.db.instance.select({ productsTotal: count() }).from(ownerProductRegistrations).where(productWhere),
      this.db.instance.select({ adsTotal: count() }).from(classifiedListings).where(adWhere),
    ]);

    return {
      usersTotal,
      ownerProductsTotal: productsTotal,
      classifiedAdsTotal: adsTotal,
    };
  }

  private async countByUser(
    table: typeof ownerProductRegistrations | typeof classifiedListings,
    userIds: number[],
  ) {
    const map = new Map<number, number>();
    if (userIds.length === 0) return map;

    const rows = await this.db.instance
      .select({
        userId: table.userId,
        total: count(),
      })
      .from(table)
      .where(and(inArray(table.userId, userIds), isNull(table.deletedAt)))
      .groupBy(table.userId);

    for (const row of rows) {
      map.set(row.userId, Number(row.total));
    }
    return map;
  }

  private buildUserFilters(query: Pick<AdminCrmListQueryType, "phone" | "startDate" | "endDate">) {
    const filters: SQL[] = [isNull(users.deletedAt)];

    if (query.phone?.trim()) {
      const digits = toLatinDigits(query.phone.trim());
      filters.push(like(users.phone, `%${digits}%`));
    }

    if (query.startDate) {
      filters.push(gte(users.createdAt, parseDayStart(query.startDate)));
    }
    if (query.endDate) {
      filters.push(lte(users.createdAt, parseDayEnd(query.endDate)));
    }

    return and(...filters);
  }

  private listingDateConditions(
    createdAtColumn: AnyColumn,
    query: Pick<AdminCrmExportQueryType, "startDate" | "endDate">,
  ) {
    const filters: SQL[] = [];
    if (query.startDate) filters.push(gte(createdAtColumn, parseDayStart(query.startDate)));
    if (query.endDate) filters.push(lte(createdAtColumn, parseDayEnd(query.endDate)));
    return filters;
  }

  private buildListingDateFilters(
    table: typeof ownerProductRegistrations | typeof classifiedListings,
    query: AdminCrmExportQueryType,
  ) {
    return and(isNull(table.deletedAt), ...this.listingDateConditions(table.createdAt, query));
  }

  private async fetchDistinctPhonesFromListings(
    table: typeof ownerProductRegistrations | typeof classifiedListings,
    query: AdminCrmExportQueryType,
  ) {
    const where = this.buildListingDateFilters(table, query);
    const orderBy = query.sortOrder === "asc" ? asc(table.id) : desc(table.id);

    let dbQuery = this.db.instance
      .selectDistinct({ phone: users.phone })
      .from(table)
      .innerJoin(users, eq(table.userId, users.id))
      .where(and(where, isNull(users.deletedAt)))
      .orderBy(orderBy);

    if (query.limit) {
      dbQuery = dbQuery.limit(query.limit) as typeof dbQuery;
    }

    const rows = await dbQuery;
    return rows.map((row) => row.phone).filter(Boolean);
  }
}

export const adminCrmService = new AdminCrmService(dbServiceInstance);
