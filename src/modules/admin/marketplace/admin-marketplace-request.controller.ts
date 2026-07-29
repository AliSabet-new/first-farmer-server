import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import {
  adminMarketplaceRequestService,
  AdminMarketplaceRequestService,
} from "@modules/admin/marketplace/admin-marketplace-request.service";
import type {
  AdminMarketplaceRequestApprovalBodyType,
  AdminMarketplaceRequestListQueryType,
} from "@modules/admin/marketplace/admin-marketplace-request.dto";

export class AdminMarketplaceRequestController {
  constructor(private readonly service: AdminMarketplaceRequestService) {}

  find = catchAsync(async (req, res) => {
    const query = (req as { validatedQuery?: AdminMarketplaceRequestListQueryType }).validatedQuery!;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  review = catchAsync<AdminMarketplaceRequestApprovalBodyType>(async (req, res) => {
    const data = await this.service.review(AdminUtils.parseId(req), req.userId!, req.body);
    res.json(ApiResponse.success(data, "وضعیت تأیید درخواست به‌روزرسانی شد"));
  });
}

export const adminMarketplaceRequestController = new AdminMarketplaceRequestController(
  adminMarketplaceRequestService,
);
