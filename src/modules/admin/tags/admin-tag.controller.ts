import { ApiResponse, catchAsync } from "@/core";

import { adminTagService, AdminTagService } from "@modules/admin/tags/admin-tag.service";
import type {
  AdminTagCreateBodyType,
  AdminTagListQueryType,
  AdminTagUpdateBodyType,
} from "@modules/admin/tags/admin-tag.dto";

export class AdminTagController {
  constructor(private readonly service: AdminTagService) {}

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
    const data = await this.service.create(req.body);
    res.status(201).json(ApiResponse.success(data, "برچسب ایجاد شد"));
  });

  update = catchAsync<AdminTagUpdateBodyType>(async (req, res) => {
    const data = await this.service.update(Number(req.params.id), req.body);
    res.json(ApiResponse.success(data, "برچسب به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(Number(req.params.id));
    res.json(ApiResponse.success(data, "برچسب حذف شد"));
  });
}

export const adminTagController = new AdminTagController(adminTagService);
