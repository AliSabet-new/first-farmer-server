import type { Response } from "express";

import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminCrmService, adminCrmService } from "@modules/admin/crm/admin-crm.service";
import type { AdminCrmExportQueryType, AdminCrmListQueryType } from "@modules/admin/crm/admin-crm.dto";

const sendXlsx = (res: Response, buffer: Buffer, filename: string) => {
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(buffer);
};

const exportFilename = (prefix: string, query: AdminCrmExportQueryType) => {
  const start = query.startDate?.slice(0, 10) ?? "all";
  const end = query.endDate?.slice(0, 10) ?? "all";
  return `${prefix}_${start}_${end}.xlsx`;
};

export class AdminCrmController {
  constructor(private readonly service: AdminCrmService) {}

  list = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminCrmListQueryType;
    const result = await this.service.list(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  exportUsers = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminCrmExportQueryType;
    const buffer = await this.service.exportUserPhones(query);
    sendXlsx(res, buffer, exportFilename("users_phones", query));
  });

  exportAds = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminCrmExportQueryType;
    const buffer = await this.service.exportAdOwnerPhones(query);
    sendXlsx(res, buffer, exportFilename("ads_phones", query));
  });

  exportProducts = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminCrmExportQueryType;
    const buffer = await this.service.exportProductOwnerPhones(query);
    sendXlsx(res, buffer, exportFilename("products_phones", query));
  });
}

export const adminCrmController = new AdminCrmController(adminCrmService);
