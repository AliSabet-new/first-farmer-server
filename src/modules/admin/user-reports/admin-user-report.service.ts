import { and, asc, count, desc, eq, gte, isNull, ne, type SQL } from "drizzle-orm";
import * as XLSX from "xlsx";

import { classifiedListings, ownerProductRegistrations, users } from "@/config";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { listingVisibilityMeta, listingVisibilityExpiredWhere, listingVisibilityWhere } from "@modules/listing/listing-feed.utils";
import { listingWindowDays, platformSettingsServiceInstance } from "@modules/platform-settings";

import type {
  AdminUserAdReportQueryType,
  AdminUserProductReportQueryType,
} from "@modules/admin/user-reports/admin-user-report.dto";

const SORT_MAP = {
  phone: users.phone,
  title: ownerProductRegistrations.title,
  status: ownerProductRegistrations.status,
  approvalStatus: ownerProductRegistrations.approvalStatus,
  expiresAt: ownerProductRegistrations.expiresAt,
} as const;

type ReportRow = {
  productId: number;
  userId: number;
  phone: string;
  userStatus: "ACTIVE" | "INACTIVE";
  productCount: number;
  title: string | null;
  status: "ACTIVE" | "INACTIVE";
  approvalStatus: "APPROVED" | "PENDING" | "REJECTED";
  publishedAt: Date | null;
  expiresAt: Date | null;
  visibilityExpiresAt: string | null;
  availabilityStatus: "active" | "expired";
};

type AdReportRow = {
  adId: number;
  userId: number;
  phone: string;
  userStatus: "ACTIVE" | "INACTIVE";
  adCount: number;
  title: string;
  status: "ACTIVE" | "INACTIVE";
  approvalStatus: "APPROVED" | "PENDING" | "REJECTED";
  createdAt: Date;
  publishedAt: Date | null;
  expiresAt: Date | null;
  visibilityExpiresAt: string | null;
  availabilityStatus: "active" | "expired";
};

const AD_SORT_MAP = {
  userId: users.id,
  phone: users.phone,
  title: classifiedListings.title,
  status: classifiedListings.status,
  approvalStatus: classifiedListings.approvalStatus,
  createdAt: classifiedListings.createdAt,
  publishedAt: classifiedListings.publishedAt,
  expiresAt: classifiedListings.expiresAt,
} as const;

export class AdminUserReportService {
  constructor(private readonly db: DBService) {}

  async productReport(query: AdminUserProductReportQueryType) {
    const { page, limit } = query;
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    const visibilityDays = listingWindowDays(expirySettings, "ownerProduct");
    const where = this.buildProductFilters(query, visibilityDays);
    const eligibleUsers = this.buildEligibleUsersSubquery(query, visibilityDays);
    const orderBy =
      query.sortBy === "productCount"
        ? query.sortOrder === "asc"
          ? asc(eligibleUsers.productCount)
          : desc(eligibleUsers.productCount)
        : query.sortOrder === "asc"
          ? asc(SORT_MAP[query.sortBy])
          : desc(SORT_MAP[query.sortBy]);

    const [data, [{ total }]] = await Promise.all([
      this.fetchRows(query, eligibleUsers, where, orderBy, limit, page * limit),
      this.db.instance
        .select({ total: count() })
        .from(ownerProductRegistrations)
        .innerJoin(users, eq(ownerProductRegistrations.userId, users.id))
        .innerJoin(eligibleUsers, eq(ownerProductRegistrations.userId, eligibleUsers.userId))
        .where(where),
    ]);

    return {
      data,
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async exportProductReport(query: AdminUserProductReportQueryType) {
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    const visibilityDays = listingWindowDays(expirySettings, "ownerProduct");
    const where = this.buildProductFilters(query, visibilityDays);
    const eligibleUsers = this.buildEligibleUsersSubquery(query, visibilityDays);
    const orderBy =
      query.sortBy === "productCount"
        ? query.sortOrder === "asc"
          ? asc(eligibleUsers.productCount)
          : desc(eligibleUsers.productCount)
        : query.sortOrder === "asc"
          ? asc(SORT_MAP[query.sortBy])
          : desc(SORT_MAP[query.sortBy]);
    const rows = await this.fetchRows(query, eligibleUsers, where, orderBy);

    const detailRows = rows.map((row) => ({
      "شماره موبایل": row.phone,
      "تعداد کل محصولات": row.productCount,
      "عنوان محصول": row.title ?? "",
      "وضعیت محصول": row.availabilityStatus === "active" ? "فعال" : "منقضی‌شده",
      "وضعیت ثبت": row.status === "ACTIVE" ? "فعال" : "غیرفعال",
      "وضعیت تأیید": this.approvalLabel(row.approvalStatus),
      "تاریخ انقضا": row.visibilityExpiresAt ? new Date(row.visibilityExpiresAt) : "",
    }));

    const summaryMap = new Map<number, { phone: string; productCount: number }>();
    for (const row of rows) {
      const current = summaryMap.get(row.userId);
      if (current) current.productCount = Math.max(current.productCount, row.productCount);
      else summaryMap.set(row.userId, { phone: row.phone, productCount: row.productCount });
    }
    const summaryRows = [...summaryMap.values()].map((row) => ({
      "شماره موبایل": row.phone,
      "تعداد محصولات مطابق فیلتر": row.productCount,
    }));

    const workbook = XLSX.utils.book_new();
    const detailsSheet = XLSX.utils.json_to_sheet(detailRows);
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(workbook, detailsSheet, "Products Details");
    XLSX.utils.book_append_sheet(workbook, summarySheet, "Users Summary");
    return Buffer.from(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
  }

  async adReport(query: AdminUserAdReportQueryType) {
    const { page, limit } = query;
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    const visibilityDays = listingWindowDays(expirySettings, "classified");
    const where = this.buildAdFilters(query, visibilityDays);
    const eligibleUsers = this.buildEligibleAdUsersSubquery(query, visibilityDays);
    const orderBy = this.buildAdOrderBy(query, eligibleUsers);

    const [data, [{ total }], [{ eligibleUserCount }], [{ extractedAdCount }]] = await Promise.all([
      this.fetchAdRows(eligibleUsers, where, orderBy, limit, page * limit, visibilityDays),
      this.db.instance
        .select({ total: count() })
        .from(classifiedListings)
        .innerJoin(users, eq(classifiedListings.userId, users.id))
        .innerJoin(eligibleUsers, eq(classifiedListings.userId, eligibleUsers.userId))
        .where(where),
      this.db.instance
        .select({ eligibleUserCount: count() })
        .from(users)
        .innerJoin(eligibleUsers, eq(users.id, eligibleUsers.userId))
        .where(query.userStatus === "all" ? isNull(users.deletedAt) : and(isNull(users.deletedAt), eq(users.status, query.userStatus))),
      this.db.instance
        .select({ extractedAdCount: count() })
        .from(classifiedListings)
        .innerJoin(users, eq(classifiedListings.userId, users.id))
        .innerJoin(eligibleUsers, eq(classifiedListings.userId, eligibleUsers.userId))
        .where(where),
    ]);

    return {
      data,
      pagination: AdminUtils.buildPagination(page, limit, total),
      summary: {
        eligibleUsersTotal: Number(eligibleUserCount),
        adsTotal: Number(extractedAdCount),
      },
    };
  }

  async exportAdReport(query: AdminUserAdReportQueryType) {
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    const visibilityDays = listingWindowDays(expirySettings, "classified");
    const where = this.buildAdFilters(query, visibilityDays);
    const eligibleUsers = this.buildEligibleAdUsersSubquery(query, visibilityDays);
    const orderBy = this.buildAdOrderBy(query, eligibleUsers);
    const rows = await this.fetchAdRows(eligibleUsers, where, orderBy, undefined, undefined, visibilityDays);

    const detailRows = rows.map((row) => ({
      "User ID": row.userId,
      "Phone Number": row.phone,
      "Ad Title": row.title,
      "Ad Status": row.availabilityStatus === "active" ? "Active" : "Expired",
      "Approval Status": row.approvalStatus,
      "Created At": row.createdAt,
      "Expiration Date": row.visibilityExpiresAt ? new Date(row.visibilityExpiresAt) : "",
    }));

    const summaryMap = new Map<number, { userId: number; phone: string; adCount: number }>();
    for (const row of rows) {
      const current = summaryMap.get(row.userId);
      if (current) current.adCount = Math.max(current.adCount, row.adCount);
      else summaryMap.set(row.userId, { userId: row.userId, phone: row.phone, adCount: row.adCount });
    }
    const summaryRows = [...summaryMap.values()].map((row) => ({
      "User ID": row.userId,
      "Phone Number": row.phone,
      "Total Ads": row.adCount,
    }));

    const workbook = XLSX.utils.book_new();
    const detailsSheet = XLSX.utils.json_to_sheet(detailRows);
    const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
    XLSX.utils.book_append_sheet(workbook, detailsSheet, "Ads Details");
    XLSX.utils.book_append_sheet(workbook, summarySheet, "Users Summary");
    return Buffer.from(XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }));
  }

  private buildEligibleAdUsersSubquery(query: AdminUserAdReportQueryType, visibilityDays: number) {
    const filters = and(
      isNull(classifiedListings.deletedAt),
      ne(classifiedListings.approvalStatus, "REJECTED"),
      query.approvalStatus && query.approvalStatus !== "REJECTED"
        ? eq(classifiedListings.approvalStatus, query.approvalStatus)
        : undefined,
      this.buildAdExpiryFilter(query.adStatus, visibilityDays),
    );

    return this.db.instance
      .select({
        userId: classifiedListings.userId,
        adCount: count().as("ad_count"),
      })
      .from(classifiedListings)
      .where(filters)
      .groupBy(classifiedListings.userId)
      .having(gte(count(), query.minAds))
      .as("eligible_ad_users");
  }

  private buildAdFilters(query: AdminUserAdReportQueryType, visibilityDays: number) {
    const filters: SQL[] = [
      isNull(classifiedListings.deletedAt),
      isNull(users.deletedAt),
      ne(classifiedListings.approvalStatus, "REJECTED"),
    ];
    if (query.approvalStatus && query.approvalStatus !== "REJECTED") {
      filters.push(eq(classifiedListings.approvalStatus, query.approvalStatus));
    }
    if (query.userStatus !== "all") {
      filters.push(eq(users.status, query.userStatus));
    }
    const expiryFilter = this.buildAdExpiryFilter(query.adStatus, visibilityDays);
    if (expiryFilter) filters.push(expiryFilter);
    return and(...filters);
  }

  private buildAdExpiryFilter(status: "all" | "active" | "expired", visibilityDays: number) {
    const now = new Date();
    if (status === "active") {
      return listingVisibilityWhere(
        classifiedListings.publishedAt,
        visibilityDays,
        now,
        classifiedListings.expiresAt,
      );
    }
    if (status === "expired") {
      return listingVisibilityExpiredWhere(
        classifiedListings.publishedAt,
        visibilityDays,
        now,
        classifiedListings.expiresAt,
      );
    }
    return undefined;
  }

  private buildAdOrderBy(
    query: AdminUserAdReportQueryType,
    eligibleUsers: ReturnType<AdminUserReportService["buildEligibleAdUsersSubquery"]>,
  ) {
    if (query.sortBy === "adCount") {
      return query.sortOrder === "asc" ? asc(eligibleUsers.adCount) : desc(eligibleUsers.adCount);
    }
    const column = AD_SORT_MAP[query.sortBy];
    return query.sortOrder === "asc" ? asc(column) : desc(column);
  }

  private async fetchAdRows(
    eligibleUsers: ReturnType<AdminUserReportService["buildEligibleAdUsersSubquery"]>,
    where: SQL | undefined,
    orderBy: SQL,
    limit: number | undefined,
    offset: number | undefined,
    visibilityDays: number,
  ) {
    const dbQuery = this.db.instance
      .select({
        adId: classifiedListings.id,
        userId: users.id,
        phone: users.phone,
        userStatus: users.status,
        adCount: eligibleUsers.adCount,
        title: classifiedListings.title,
        status: classifiedListings.status,
        approvalStatus: classifiedListings.approvalStatus,
        createdAt: classifiedListings.createdAt,
        publishedAt: classifiedListings.publishedAt,
        expiresAt: classifiedListings.expiresAt,
      })
      .from(classifiedListings)
      .innerJoin(users, eq(classifiedListings.userId, users.id))
      .innerJoin(eligibleUsers, eq(classifiedListings.userId, eligibleUsers.userId))
      .where(where)
      .orderBy(orderBy);

    const limitedQuery = limit == null ? dbQuery : dbQuery.limit(limit);
    const rows = await (offset == null ? limitedQuery : limitedQuery.offset(offset));
    const now = new Date();

    return rows.map((row): AdReportRow => {
      const meta = listingVisibilityMeta(row.publishedAt, visibilityDays, now, row.expiresAt);
      return {
        ...row,
        adCount: Number(row.adCount),
        visibilityExpiresAt: meta.expiresAt,
        availabilityStatus: meta.isExpired ? "expired" : "active",
      };
    });
  }

  private buildEligibleUsersSubquery(query: AdminUserProductReportQueryType, visibilityDays: number) {
    const productFilters = and(
      isNull(ownerProductRegistrations.deletedAt),
      query.approvalStatus ? eq(ownerProductRegistrations.approvalStatus, query.approvalStatus) : undefined,
      this.buildExpiryFilter(query.productStatus, visibilityDays),
    );

    return this.db.instance
      .select({
        userId: ownerProductRegistrations.userId,
        productCount: count().as("product_count"),
      })
      .from(ownerProductRegistrations)
      .where(productFilters)
      .groupBy(ownerProductRegistrations.userId)
      .having(gte(count(), query.minProducts))
      .as("eligible_users");
  }

  private buildProductFilters(query: AdminUserProductReportQueryType, visibilityDays: number) {
    const filters: SQL[] = [
      isNull(ownerProductRegistrations.deletedAt),
      isNull(users.deletedAt),
    ];
    if (query.approvalStatus) {
      filters.push(eq(ownerProductRegistrations.approvalStatus, query.approvalStatus));
    }
    if (query.userStatus !== "all") {
      filters.push(eq(users.status, query.userStatus));
    }
    const expiryFilter = this.buildExpiryFilter(query.productStatus, visibilityDays);
    if (expiryFilter) filters.push(expiryFilter);
    return and(...filters);
  }

  private buildExpiryFilter(status: "all" | "active" | "expired", visibilityDays: number) {
    const now = new Date();
    if (status === "active") {
      return listingVisibilityWhere(
        ownerProductRegistrations.publishedAt,
        visibilityDays,
        now,
        ownerProductRegistrations.expiresAt,
      );
    }
    if (status === "expired") {
      return listingVisibilityExpiredWhere(
        ownerProductRegistrations.publishedAt,
        visibilityDays,
        now,
        ownerProductRegistrations.expiresAt,
      );
    }
    return undefined;
  }

  private async fetchRows(
    query: AdminUserProductReportQueryType,
    eligibleUsers: ReturnType<AdminUserReportService["buildEligibleUsersSubquery"]>,
    where: SQL | undefined,
    orderBy: SQL,
    limit?: number,
    offset?: number,
  ) {
    const dbQuery = this.db.instance
      .select({
        productId: ownerProductRegistrations.id,
        userId: users.id,
        phone: users.phone,
        userStatus: users.status,
        productCount: eligibleUsers.productCount,
        title: ownerProductRegistrations.title,
        status: ownerProductRegistrations.status,
        approvalStatus: ownerProductRegistrations.approvalStatus,
        publishedAt: ownerProductRegistrations.publishedAt,
        expiresAt: ownerProductRegistrations.expiresAt,
      })
      .from(ownerProductRegistrations)
      .innerJoin(users, eq(ownerProductRegistrations.userId, users.id))
      .innerJoin(eligibleUsers, eq(ownerProductRegistrations.userId, eligibleUsers.userId))
      .where(where)
      .orderBy(orderBy);

    const limitedQuery = limit == null ? dbQuery : dbQuery.limit(limit);
    const rows = await (offset == null ? limitedQuery : limitedQuery.offset(offset));
    const expirySettings = await platformSettingsServiceInstance.get("listing_expiry");
    const visibilityDays = listingWindowDays(expirySettings, "ownerProduct");
    const now = new Date();

    return rows.map((row): ReportRow => {
      const meta = listingVisibilityMeta(row.publishedAt, visibilityDays, now, row.expiresAt);
      return {
        ...row,
        productCount: Number(row.productCount),
        visibilityExpiresAt: meta.expiresAt,
        availabilityStatus: meta.isExpired ? "expired" : "active",
      };
    });
  }

  private approvalLabel(status: "APPROVED" | "PENDING" | "REJECTED") {
    return status === "APPROVED" ? "تأییدشده" : status === "PENDING" ? "در انتظار" : "ردشده";
  }
}

export const adminUserReportService = new AdminUserReportService(dbServiceInstance);
