import { ApiResponse, catchAsync } from "@/core";

import { categoryServiceInstance, CategoryService } from "@modules/category/category.service";
import type { CategoryListQuerySchemaType, CategoryTreeQuerySchemaType } from "@modules/category/category.dto";

export class CategoryController {
  constructor(private readonly service: CategoryService) {}

  list = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CategoryListQuerySchemaType;
    const data = await this.service.list(query);
    res.json(ApiResponse.success(data, "فهرست دسته‌بندی‌ها"));
  });

  tree = catchAsync(async (req, res) => {
    const query = req.validatedQuery as CategoryTreeQuerySchemaType;
    const data = await this.service.tree(query);
    res.json(ApiResponse.success(data, "درخت دسته‌بندی‌ها"));
  });

  getPublic = catchAsync(async (req, res) => {
    const data = await this.service.getPublic(Number(req.params.id));
    res.json(ApiResponse.success(data, "دسته‌بندی یافت شد"));
  });
}

export const categoryControllerInstance = new CategoryController(categoryServiceInstance);
