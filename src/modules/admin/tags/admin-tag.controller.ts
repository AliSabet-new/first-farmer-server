import type { Request } from "express";

import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";

import { adminTagService, AdminTagService } from "@modules/admin/tags/admin-tag.service";
import type {
  AdminTagCreateBodyType,
  AdminTagListQueryType,
  AdminTagUpdateBodyType,
} from "@modules/admin/tags/admin-tag.dto";

type ImagePayload = { icon?: string | null };

export class AdminTagController {
  constructor(
    private readonly service: AdminTagService,
    private readonly files: FileHelpers,
  ) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminTagListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(Number(req.params.id));
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminTagCreateBodyType>(async (req, res) => {
    const { clearIcon, ...data } = req.body;
    const images = this.resolveIcon(req, { clearIcon });
    const created = await this.service.create(data, images);
    res.status(201).json(ApiResponse.success(created, "برچسب ایجاد شد"));
  });

  update = catchAsync<AdminTagUpdateBodyType>(async (req, res) => {
    const { clearIcon, ...data } = req.body;
    const images = this.resolveIcon(req, { clearIcon });
    const updated = await this.service.update(Number(req.params.id), data, images);
    res.json(ApiResponse.success(updated, "برچسب به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(Number(req.params.id));
    res.json(ApiResponse.success(data, "برچسب حذف شد"));
  });

  private resolveIcon(req: Request, flags: { clearIcon?: boolean }): ImagePayload {
    const result: ImagePayload = {};
    const iconPath = this.files.getFileByField(req, "icon")?.path;

    if (iconPath) result.icon = iconPath;
    else if (flags.clearIcon) result.icon = null;

    return result;
  }
}

export const adminTagController = new AdminTagController(adminTagService, fileHelpers);
