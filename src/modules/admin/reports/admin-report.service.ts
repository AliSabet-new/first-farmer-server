import { and, asc, count, desc, eq, like, or } from "drizzle-orm";

import { persianLike } from "@/common/utils/persian-search.utils";
import { reports, users } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { REPORT_DETAIL_SELECT } from "@modules/report/report.constants";
import { resolveAdminReportEntityContext } from "@modules/admin/reports/admin-report-entity.utils";
import { notifyReporterReportStatusChanged } from "@modules/admin/reports/admin-report-notify.utils";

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
      data: await Promise.all(
        data.map(async (row) => {
          const context =
            row.entityType && row.entityId != null
              ? await resolveAdminReportEntityContext(this.db.instance, row.entityType, row.entityId, {
                  preferredKind: row.entityKind,
                })
              : { entity: null, reportedPerson: null };

          return {
            ...row,
            reporterName: [row.reporterFirstName, row.reporterLastName].filter(Boolean).join(" ") || null,
            entityTitle: context.entity?.title ?? null,
            entityMissing: context.entity?.missing ?? null,
          };
        }),
      ),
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

    const context =
      row.entityType && row.entityId != null
        ? await resolveAdminReportEntityContext(this.db.instance, row.entityType, row.entityId, {
            preferredKind: row.entityKind,
          })
        : { entity: null, reportedPerson: null };

    return {
      ...row,
      reporterName: [row.reporterFirstName, row.reporterLastName].filter(Boolean).join(" ") || null,
      /** @deprecated Prefer reportedEntity */
      entity: context.entity,
      reportedEntity: context.entity,
      reportedPerson: context.reportedPerson,
    };
  }

  async update(id: number, data: AdminReportUpdateBodyType) {
    const [before] = await this.db.instance
      .select({
        id: reports.id,
        reporterUserId: reports.reporterUserId,
        status: reports.status,
        entityType: reports.entityType,
        entityId: reports.entityId,
      })
      .from(reports)
      .where(eq(reports.id, id))
      .limit(1);
    if (!before) throw createError(Errors.NotFound);

    const statusChanged = before.status !== data.status;
    await this.db.instance.update(reports).set(patchPayload({ status: data.status })).where(eq(reports.id, id));

    if (statusChanged && before.reporterUserId != null) {
      notifyReporterReportStatusChanged({
        userId: before.reporterUserId,
        reportId: before.id,
        status: data.status,
        entityType: before.entityType,
        entityId: before.entityId,
      });
    }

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
      search ? persianLike(reports.description, search) : undefined,
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance.select({ id: reports.id }).from(reports).where(eq(reports.id, id)).limit(1);
    if (!row) throw createError(Errors.NotFound);
  }
}

export const adminReportService = new AdminReportService(dbServiceInstance);
