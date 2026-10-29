import type { Request } from "express";

import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";

import {
  adminPodcastGroupService,
  AdminPodcastGroupService,
} from "@modules/admin/podcast-groups/admin-podcast-group.service";
import type {
  AdminPodcastGroupCreateBodyType,
  AdminPodcastGroupListQueryType,
  AdminPodcastGroupUpdateBodyType,
} from "@modules/admin/podcast-groups/admin-podcast-group.dto";

export class AdminPodcastGroupController {
  constructor(
    private readonly service: AdminPodcastGroupService,
    private readonly files: FileHelpers,
  ) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminPodcastGroupListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminPodcastGroupCreateBodyType>(async (req, res) => {
    const { clearCover, ...data } = req.body;
    const coverPath = this.resolveCover(req, { clearCover });
    const created = await this.service.create(data, coverPath);
    res.status(201).json(ApiResponse.success(created, "گروه پادکست ایجاد شد"));
  });

  update = catchAsync<AdminPodcastGroupUpdateBodyType>(async (req, res) => {
    const { clearCover, ...data } = req.body;
    const coverPath = this.resolveCover(req, { clearCover });
    const updated = await this.service.update(Number(req.params.id), data, coverPath);
    res.json(ApiResponse.success(updated, "گروه پادکست به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(Number(req.params.id));
    res.json(ApiResponse.success(data, "گروه پادکست حذف شد"));
  });

  private resolveCover(req: Request, flags: { clearCover?: boolean }) {
    const coverPath = this.files.getFileByField(req, "cover")?.path;
    if (coverPath) return coverPath;
    if (flags.clearCover) return null;
    return undefined;
  }
}

export const adminPodcastGroupController = new AdminPodcastGroupController(
  adminPodcastGroupService,
  fileHelpers,
);
