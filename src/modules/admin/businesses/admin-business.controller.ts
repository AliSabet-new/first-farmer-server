import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { adminBusinessService, AdminBusinessService } from "@modules/admin/businesses/admin-business.service";
import type { AdminBusinessListQueryType, AdminBusinessStatusBodyType } from "@modules/admin/businesses/admin-business.dto";

export class AdminBusinessController {
  constructor(private readonly service: AdminBusinessService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminBusinessListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  updateStatus = catchAsync<AdminBusinessStatusBodyType>(async (req, res) => {
    const data = await this.service.updateStatus(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(data, "وضعیت کسب‌وکار به‌روزرسانی شد"));
  });
}

export const adminBusinessController = new AdminBusinessController(adminBusinessService);
