import { and, count, desc, eq } from "drizzle-orm";

import { reports } from "@/config";
import { ErrorDefinitions, patchPayload } from "@/common";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { AppError, DBService, dbServiceInstance } from "@/core";

import { REPORT_DETAIL_SELECT, REPORT_LIST_SELECT } from "@modules/report/report.constants";
import { assertReportEntityExists } from "@modules/report/report-entity.utils";
import type {
  CreateReportSchemaType,
  ReportMineQuerySchemaType,
  UpdateReportSchemaType,
} from "@modules/report/report.dto";

export class ReportService {
  constructor(private readonly db: DBService) {}

  async listMine(userId: number, query: ReportMineQuerySchemaType) {
    const { page, limit } = query;
    const offset = page * limit;
    const where = eq(reports.reporterUserId, userId);

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select(REPORT_LIST_SELECT)
        .from(reports)
        .where(where)
        .orderBy(desc(reports.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.instance.select({ total: count() }).from(reports).where(where),
    ]);

    return { data: rows, pagination: buildPagePagination(page, limit, total) };
  }

  async getMine(userId: number, id: number) {
    const [row] = await this.db.instance
      .select(REPORT_DETAIL_SELECT)
      .from(reports)
      .where(and(eq(reports.id, id), eq(reports.reporterUserId, userId)))
      .limit(1);

    if (!row) throw new AppError(...ErrorDefinitions.Resource.NotFound);
    return row;
  }

  async create(userId: number, data: CreateReportSchemaType) {
    return this.db.instance.transaction(async (tx) => {
      await assertReportEntityExists(tx, data.entityType, data.entityId, userId);

      const [inserted] = await tx
        .insert(reports)
        .values({
          reporterUserId: userId,
          entityType: data.entityType,
          entityId: data.entityId,
          entityKind: data.entityType === "BUSINESS" ? (data.entityKind ?? null) : null,
          description: data.description,
          status: "OPEN",
        })
        .$returningId();

      const [row] = await tx
        .select(REPORT_DETAIL_SELECT)
        .from(reports)
        .where(eq(reports.id, inserted.id))
        .limit(1);

      if (!row) throw new AppError(...ErrorDefinitions.Http.Internal);
      return row;
    });
  }

  async updateMine(userId: number, id: number, data: UpdateReportSchemaType) {
    const existing = await this.getMine(userId, id);
    if (existing.status !== "OPEN") {
      throw new AppError("فقط گزارش‌های باز قابل ویرایش هستند.", 400);
    }

    await this.db.instance
      .update(reports)
      .set(patchPayload({ description: data.description }))
      .where(and(eq(reports.id, id), eq(reports.reporterUserId, userId)));

    return this.getMine(userId, id);
  }

  async removeMine(userId: number, id: number) {
    const existing = await this.getMine(userId, id);
    if (existing.status !== "OPEN") {
      throw new AppError("فقط گزارش‌های باز قابل حذف هستند.", 400);
    }

    await this.db.instance.delete(reports).where(and(eq(reports.id, id), eq(reports.reporterUserId, userId)));
    return { id, deleted: true };
  }
}

export const reportServiceInstance = new ReportService(dbServiceInstance);
