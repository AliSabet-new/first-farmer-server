import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminReviewService, adminReviewService } from "@modules/admin/reviews/admin-review.service";
import type {
  AdminReviewListQueryType,
  AdminReviewUpdateBodyType,
} from "@modules/admin/reviews/admin-review.dto";

export class AdminReviewController {
  constructor(private readonly service: AdminReviewService) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminReviewListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  update = catchAsync<AdminReviewUpdateBodyType>(async (req, res) => {
    const data = await this.service.update(AdminUtils.parseId(req), req.body);
    res.json(ApiResponse.success(data, "وضعیت نظر به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "نظر حذف شد"));
  });
}

export const adminReviewController = new AdminReviewController(adminReviewService);
