import { ApiResponse, catchAsync } from "@/core";

import type { CreateBusinessReviewSchemaType } from "@modules/business/business-review.dto";
import { businessReviewServiceInstance } from "@modules/business/business-review.service";

export class BusinessReviewController {
  listPublic = catchAsync(async (req, res) => {
    const businessId = Number(req.params.businessId);
    const data = await businessReviewServiceInstance.listPublicByBusinessId(businessId);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<CreateBusinessReviewSchemaType>(async (req, res) => {
    const businessId = Number(req.params.businessId);
    const data = await businessReviewServiceInstance.createByBusinessId(
      req.userId!,
      businessId,
      req.body,
    );
    res
      .status(201)
      .json(ApiResponse.success(data, "نظر شما ثبت شد و پس از تأیید نمایش داده می‌شود"));
  });
}

export const businessReviewControllerInstance = new BusinessReviewController();
