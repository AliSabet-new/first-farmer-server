import { and, asc, count, desc, eq, like, or } from "drizzle-orm";

import { reports, users } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { REPORT_DETAIL_SELECT } from "@modules/report/report.constants";

import type {
  AdminReportListQueryType,
  AdminReportUpdateBodyType,
} from "@modules/admin/reports/admin-report.dto";

const SORT_MAP = {
  createdAt: reports.createdAt,
  id: reports.id,
  status: reports.status,
} as const;

export class AdminReportService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminReportListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select({
          ...REPORT_DETAIL_SELECT,
          reporterPhone: users.phone,
          reporterFirstName: users.firstName,
          reporterLastName: users.lastName,
        })
        .from(reports)
        .leftJoin(users, eq(reports.reporterUserId, users.id))
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(reports).where(where),
    ]);

    return {
      data: data.map((row) => ({
        ...row,
        reporterName: [row.reporterFirstName, row.reporterLastName].filter(Boolean).join(" ") || null,
      })),
      pagination: AdminUtils.buildPagination(page, limit, total),
    };
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select({
        ...REPORT_DETAIL_SELECT,
        reporterPhone: users.phone,
        reporterFirstName: users.firstName,
        reporterLastName: users.lastName,
      })
      .from(reports)
      .leftJoin(users, eq(reports.reporterUserId, users.id))
      .where(eq(reports.id, id))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    return {
      ...row,
      reporterName: [row.reporterFirstName, row.reporterLastName].filter(Boolean).join(" ") || null,
    };
  }

  async update(id: number, data: AdminReportUpdateBodyType) {
    await this.assertExists(id);
    await this.db.instance.update(reports).set(patchPayload({ status: data.status })).where(eq(reports.id, id));
    return this.findOne(id);
  }

  async remove(id: number) {
    await this.assertExists(id);
    await this.db.instance.delete(reports).where(eq(reports.id, id));
    return { id, deleted: true };
  }

  private buildFilters(query: AdminReportListQueryType) {
    const { search, status, entityType, reporterUserId } = query;

    return and(
      status ? eq(reports.status, status) : undefined,
      entityType ? eq(reports.entityType, entityType) : undefined,
      reporterUserId ? eq(reports.reporterUserId, reporterUserId) : undefined,
      search ? or(like(reports.description, `%${search}%`)) : undefined,
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance.select({ id: reports.id }).from(reports).where(eq(reports.id, id)).limit(1);
    if (!row) throw createError(Errors.NotFound);
  }
}

export const adminReportService = new AdminReportService(dbServiceInstance);
