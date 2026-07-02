import { ApiResponse, catchAsync } from "@/core";

import { reportServiceInstance, ReportService } from "@modules/report/report.service";
import type {
  CreateReportSchemaType,
  ReportMineQuerySchemaType,
  UpdateReportSchemaType,
} from "@modules/report/report.dto";

export class ReportController {
  constructor(private readonly service: ReportService) {}

  listMine = catchAsync(async (req, res) => {
    const query = req.validatedQuery as ReportMineQuerySchemaType;
    const result = await this.service.listMine(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  getMine = catchAsync(async (req, res) => {
    const data = await this.service.getMine(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateReportSchemaType>(async (req, res) => {
    const data = await this.service.create(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "گزارش ثبت شد"));
  });

  updateMine = catchAsync<UpdateReportSchemaType>(async (req, res) => {
    const data = await this.service.updateMine(req.userId!, Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "گزارش به‌روزرسانی شد"));
  });

  removeMine = catchAsync(async (req, res) => {
    const data = await this.service.removeMine(req.userId!, Number(req.params.id));
    res.json(ApiResponse.success(data, "گزارش حذف شد"));
  });
}

export const reportControllerInstance = new ReportController(reportServiceInstance);
