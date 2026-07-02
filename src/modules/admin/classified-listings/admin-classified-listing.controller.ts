import { ApiResponse, catchAsync } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { AdminUtils } from "@modules/admin/admin.utils";
import {
  AdminClassifiedListingService,
  adminClassifiedListingService,
} from "@modules/admin/classified-listings/admin-classified-listing.service";

import type {
  AdminClassifiedListQueryType,
  AdminClassifiedUpdateBodyType,
} from "@modules/admin/classified-listings/admin-classified-listing.dto";

export class AdminClassifiedListingController {
  constructor(private readonly service: AdminClassifiedListingService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminClassifiedListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  update = catchAsync<AdminClassifiedUpdateBodyType>(async (req, res) => {
    const data = await this.service.update(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(data, "آگهی به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "آگهی حذف شد"));
  });
}

export const adminClassifiedListingController = new AdminClassifiedListingController(adminClassifiedListingService);
