import { ApiResponse, catchAsync } from "@/core";

import {
  businessFollowServiceInstance,
  BusinessFollowService,
} from "@modules/business-follow/business-follow.service";
import type {
  BusinessFollowBodySchemaType,
  BusinessFollowCheckQuerySchemaType,
  BusinessFollowFollowersListQuerySchemaType,
  BusinessFollowFollowingListQuerySchemaType,
} from "@modules/business-follow/business-follow.dto";

export class BusinessFollowController {
  constructor(private readonly service: BusinessFollowService) {}

  follow = catchAsync<BusinessFollowBodySchemaType>(async (req, res) => {
    const data = await this.service.follow(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "فروشگاه دنبال شد"));
  });

  unfollow = catchAsync<BusinessFollowBodySchemaType>(async (req, res) => {
    const data = await this.service.unfollow(req.userId!, req.body);
    res.json(ApiResponse.success(data, "دیگر دنبال نمی‌شود"));
  });

  check = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BusinessFollowCheckQuerySchemaType;
    const data = await this.service.check(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  listFollowing = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BusinessFollowFollowingListQuerySchemaType;
    const data = await this.service.listFollowing(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  listFollowers = catchAsync(async (req, res) => {
    const query = req.validatedQuery as BusinessFollowFollowersListQuerySchemaType;
    const data = await this.service.listFollowers(req.userId!, query);
    res.json(ApiResponse.success(data));
  });
}

export const businessFollowControllerInstance = new BusinessFollowController(businessFollowServiceInstance);
