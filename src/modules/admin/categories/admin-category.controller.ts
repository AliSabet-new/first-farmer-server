import type { Request } from "express";

import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { DEFAULT_CATEGORY_ICON } from "@modules/category/category.constants";
import { AdminCategoryService, adminCategoryService } from "@modules/admin/categories/admin-category.service";

import type {
  AdminCategoryCreateBodyType,
  AdminCategoryItemsQueryType,
  AdminCategoryListQueryType,
  AdminCategoryUpdateBodyType,
} from "@modules/admin/categories/admin-category.dto";

export class AdminCategoryController {
  constructor(
    private readonly service: AdminCategoryService,
    private readonly files: FileHelpers,
  ) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminCategoryListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  listTitles = catchAsync(async (req, res) => {
    const { type } = req.validatedQuery as AdminCategoryItemsQueryType;
    const data = await this.service.listTitles(AdminUtils.parseId(req), type);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminCategoryCreateBodyType>(async (req, res) => {
    const { clearIcon, ...data } = req.body;
    const images = this.resolveIcon(req, { clearIcon });
    const category = await this.service.create(data, images);
    res.status(201).json(ApiResponse.success(category, "دسته‌بندی ایجاد شد"));
  });

  update = catchAsync<AdminCategoryUpdateBodyType>(async (req, res) => {
    const { clearIcon, ...data } = req.body;
    const images = this.resolveIcon(req, { clearIcon });
    const category = await this.service.update(AdminUtils.parseId(req), data, images);
    res.json(ApiResponse.success(category, "دسته‌بندی به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "دسته‌بندی حذف شد"));
  });

  private resolveIcon(req: Request, flags: { clearIcon?: boolean }) {
    const result: { icon?: string | null } = {};
    const iconPath = this.files.getFileByField(req, "icon")?.path;

    if (iconPath) result.icon = iconPath;
    else if (flags.clearIcon) result.icon = DEFAULT_CATEGORY_ICON;

    return result;
  }
}

export const adminCategoryController = new AdminCategoryController(adminCategoryService, fileHelpers);
