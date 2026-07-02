import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import {
  AdminOwnerProductService,
  adminOwnerProductService,
} from "@modules/admin/owner-products/admin-owner-product.service";

import type {
  AdminOwnerProductListQueryType,
  AdminOwnerProductUpdateBodyType,
} from "@modules/admin/owner-products/admin-owner-product.dto";

export class AdminOwnerProductController {
  constructor(private readonly service: AdminOwnerProductService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminOwnerProductListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  update = catchAsync<AdminOwnerProductUpdateBodyType>(async (req, res) => {
    const data = await this.service.update(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(data, "محصول به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "محصول حذف شد"));
  });
}

export const adminOwnerProductController = new AdminOwnerProductController(adminOwnerProductService);
