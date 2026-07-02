import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminReportService, adminReportService } from "@modules/admin/reports/admin-report.service";
import type {
  AdminReportListQueryType,
  AdminReportUpdateBodyType,
} from "@modules/admin/reports/admin-report.dto";

export class AdminReportController {
  constructor(private readonly service: AdminReportService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminReportListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  update = catchAsync<AdminReportUpdateBodyType>(async (req, res) => {
    const data = await this.service.update(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(data, "گزارش به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "گزارش حذف شد"));
  });
}

export const adminReportController = new AdminReportController(adminReportService);
