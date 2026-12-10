import { ApiResponse, catchAsync } from "@/core";

import {
  assertCategoryExportAccess,
  assertCategoryExportCatalogAccess,
} from "@modules/admin/category-export/category-export.access";
import type { AdminCategoryExportQueryType } from "@modules/admin/category-export/category-export.dto";
import {
  adminCategoryExportService,
  type AdminCategoryExportService,
} from "@modules/admin/category-export/category-export.service";

export class AdminCategoryExportController {
  constructor(private readonly service: AdminCategoryExportService) {}

  listCategories = catchAsync(async (req, res) => {
    assertCategoryExportCatalogAccess(req.adminPermissions);
    const items = await this.service.listCategories();
    res.json(ApiResponse.success(items));
  });

  exportFile = catchAsync(async (req, res) => {
    const { categoryId, type, title } = req.validatedQuery as AdminCategoryExportQueryType;
    assertCategoryExportAccess(req.adminPermissions, type);

    const file = await this.service.export(categoryId, type, title);
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Length", String(file.buffer.length));
    res.status(200).send(file.buffer);
  });
}

export const adminCategoryExportController = new AdminCategoryExportController(adminCategoryExportService);
