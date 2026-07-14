import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import {
  adminSupplierApplicationService,
  AdminSupplierApplicationService,
} from "@modules/admin/supplier-applications/admin-supplier-application.service";
import type {
  AdminSupplierApplicationListQueryType,
  AdminSupplierApplicationReviewBodyType,
} from "@modules/admin/supplier-applications/admin-supplier-application.dto";

export class AdminSupplierApplicationController {
  constructor(private readonly service: AdminSupplierApplicationService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminSupplierApplicationListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  review = catchAsync<AdminSupplierApplicationReviewBodyType>(async (req, res) => {
    const data = await this.service.review(AdminUtils.parseId(req), req.userId!, req.body);
    res.json(ApiResponse.success(data, "وضعیت درخواست به‌روزرسانی شد"));
  });
}

export const adminSupplierApplicationController = new AdminSupplierApplicationController(adminSupplierApplicationService);
