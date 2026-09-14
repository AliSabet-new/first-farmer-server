import { ApiResponse, catchAsync } from "@/core";

import {
  supplierTrustServiceInstance,
  SupplierTrustService,
} from "@modules/business/supplier-trust.service";
import type {
  AdminSetBusinessTrustLevelBodyType,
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
    res.json(ApiResponse.success(data, "وضعیت درخواست اعتبار به‌روزرسانی شد"));
  });

  setBusinessLevel = catchAsync(async (req, res) => {
    const data = await this.service.adminSetTrustLevel(
      Number(req.params.id),
      req.userId!,
      req.body as AdminSetBusinessTrustLevelBodyType,
    );
    res.json(ApiResponse.success(data, "سطح اعتبار کسب‌وکار به‌روزرسانی شد"));
  });

  checkShahkar = catchAsync(async (req, res) => {
    const data = await this.service.adminCheckShahkar(Number(req.params.id));
    res.json(
      ApiResponse.success(
        data,
        data.matched
          ? "کد ملی با شماره موبایل مطابقت دارد"
          : "کد ملی با شماره موبایل مطابقت ندارد",
      ),
    );
  });
}

export const adminSupplierTrustController = new AdminSupplierTrustController(
  supplierTrustServiceInstance,
);
