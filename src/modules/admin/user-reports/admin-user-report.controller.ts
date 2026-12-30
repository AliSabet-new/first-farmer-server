import type { Response } from "express";

import { ApiResponse, catchAsync } from "@/core";

import { AdminUserReportService, adminUserReportService } from "@modules/admin/user-reports/admin-user-report.service";

import type {
  AdminUserAdReportQueryType,
  AdminUserProductReportQueryType,
} from "@modules/admin/user-reports/admin-user-report.dto";

const sendXlsx = (res: Response, buffer: Buffer) => {
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", 'attachment; filename="user_product_report.xlsx"');
  res.send(buffer);
};

const sendTimestampedXlsx = (res: Response, buffer: Buffer, prefix: string) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${prefix}_${timestamp}.xlsx"`);
  res.send(buffer);
};

export class AdminUserReportController {
  constructor(private readonly service: AdminUserReportService) {}

  productReport = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminUserProductReportQueryType;
    const result = await this.service.productReport(query);
    res.json(ApiResponse.success(result));
  });

  exportProductReport = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminUserProductReportQueryType;
    const buffer = await this.service.exportProductReport(query);
    sendXlsx(res, buffer);
  });

  adReport = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminUserAdReportQueryType;
    const result = await this.service.adReport(query);
    res.json(ApiResponse.success(result));
  });

  exportAdReport = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminUserAdReportQueryType;
    const buffer = await this.service.exportAdReport(query);
    sendTimestampedXlsx(res, buffer, "ad_user_report");
  });
}

export const adminUserReportController = new AdminUserReportController(adminUserReportService);
