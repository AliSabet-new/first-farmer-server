import { ApiResponse, catchAsync } from "@/core";

import {
  AdminLandingStoryService,
  adminLandingStoryService,
} from "@modules/admin/platform-settings/admin-landing-story.service";
import type {
  AdminLandingStoryBodyType,
  AdminLandingStoryTargetQueryType,
  AdminLandingStoryUpdateType,
} from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminLandingStoryController {
  constructor(private readonly service: AdminLandingStoryService) {}

  list = catchAsync(async (_req, res) => {
    const data = await this.service.list();
    res.json(ApiResponse.success(data));
  });

  targets = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminLandingStoryTargetQueryType;
    const data = await this.service.searchTargets(query.kind, query.q);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminLandingStoryBodyType>(async (req, res) => {
    const data = await this.service.create(req.userId!, req.body);
    res.status(201).json(ApiResponse.success(data, "استوری اضافه شد"));
  });

  update = catchAsync<AdminLandingStoryUpdateType>(async (req, res) => {
    const data = await this.service.update(req.userId!, req.params.itemId, req.body);
    res.json(ApiResponse.success(data, "استوری به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, req.params.itemId);
    res.json(ApiResponse.success(data, "استوری حذف شد"));
  });
}

export const adminLandingStoryController = new AdminLandingStoryController(adminLandingStoryService);
