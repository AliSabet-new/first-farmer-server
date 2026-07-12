import { ApiResponse, catchAsync } from "@/core";

import { followServiceInstance, FollowService } from "@modules/follow/follow.service";
import type {
  FollowCheckQuerySchemaType,
  FollowListQuerySchemaType,
  FollowUserBodySchemaType,
} from "@modules/follow/follow.dto";

export class FollowController {
  constructor(private readonly service: FollowService) {}

  follow = catchAsync<FollowUserBodySchemaType>(async (req, res) => {
    const data = await this.service.follow(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "دنبال شد"));
  });

  unfollow = catchAsync<FollowUserBodySchemaType>(async (req, res) => {
    const data = await this.service.unfollow(req.userId!, req.body);
    res.json(ApiResponse.success(data, "دیگر دنبال نمی‌شود"));
  });

  check = catchAsync(async (req, res) => {
    const query = req.validatedQuery as FollowCheckQuerySchemaType;
    const data = await this.service.check(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  listFollowing = catchAsync(async (req, res) => {
    const query = req.validatedQuery as FollowListQuerySchemaType;
    const data = await this.service.listFollowing(req.userId!, query);
    res.json(ApiResponse.success(data));
  });

  listFollowers = catchAsync(async (req, res) => {
    const query = req.validatedQuery as FollowListQuerySchemaType;
    const data = await this.service.listFollowers(req.userId!, query);
    res.json(ApiResponse.success(data));
  });
}

export const followControllerInstance = new FollowController(followServiceInstance);
