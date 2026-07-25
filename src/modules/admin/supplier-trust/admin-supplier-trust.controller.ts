import { ApiResponse, catchAsync } from "@/core";

import {
  supplierTrustServiceInstance,
  SupplierTrustService,
} from "@modules/business/supplier-trust.service";
import type {
  AdminSupplierTrustListQueryType,
  AdminSupplierTrustReviewBodyType,
} from "@modules/business/supplier-trust.dto";

export class AdminSupplierTrustController {
  constructor(private readonly service: SupplierTrustService) {}

  find = catchAsync(async (req, res) => {
    const data = await this.service.adminFind(req.validatedQuery as AdminSupplierTrustListQueryType);
    res.json(ApiResponse.success(data));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.adminFindOne(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  review = catchAsync<AdminSupplierTrustReviewBodyType>(async (req, res) => {
    const data = await this.service.adminReview(Number(req.params.id), req.userId!, req.body);
    res.json(ApiResponse.success(data, "وضعیت احراز هویت به‌روزرسانی شد"));
  });
}

export const adminSupplierTrustController = new AdminSupplierTrustController(
  supplierTrustServiceInstance,
);
