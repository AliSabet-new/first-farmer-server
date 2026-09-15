import { ApiResponse, catchAsync } from "@/core";

import {
  serviceTrustServiceInstance,
  ServiceTrustService,
} from "@modules/service-providers/service-trust.service";
import type {
  AdminServiceTrustListQueryType,
  AdminServiceTrustReviewBodyType,
  AdminSetServiceTrustLevelBodyType,
} from "@modules/service-providers/service-trust.dto";

export class AdminServiceTrustController {
  constructor(private readonly service: ServiceTrustService) {}

  find = catchAsync(async (req, res) => {
    const data = await this.service.adminFind(req.validatedQuery as AdminServiceTrustListQueryType);
    res.json(ApiResponse.success(data));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.adminFindOne(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  review = catchAsync<AdminServiceTrustReviewBodyType>(async (req, res) => {
    const data = await this.service.adminReview(Number(req.params.id), req.userId!, req.body);
    res.json(ApiResponse.success(data, "وضعیت درخواست اعتبار به‌روزرسانی شد"));
  });

  setServiceLevel = catchAsync(async (req, res) => {
    const data = await this.service.adminSetTrustLevel(
      Number(req.params.id),
      req.userId!,
      req.body as AdminSetServiceTrustLevelBodyType,
    );
    res.json(ApiResponse.success(data, "سطح اعتبار خدمات‌دهنده به‌روزرسانی شد"));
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

export const adminServiceTrustController = new AdminServiceTrustController(
  serviceTrustServiceInstance,
);
