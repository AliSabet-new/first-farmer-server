import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { AdminOwnerProductService, adminOwnerProductService } from "@modules/admin/owner-products/admin-owner-product.service";

import type {
  AdminOwnerProductCreateBodyType,
  AdminOwnerProductListQueryType,
  AdminOwnerProductUpdateBodyType,
} from "@modules/admin/owner-products/admin-owner-product.dto";

export class AdminOwnerProductController {
  constructor(
    private readonly service: AdminOwnerProductService,
    private readonly files: FileHelpers,
  ) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminOwnerProductListQueryType;
    const result = await this.service.find(query);
    res.json(ApiResponse.success(result));
  });

  findOne = catchAsync(async (req, res) => {
    const data = await this.service.findOne(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data));
  });

  findByOwnerPhone = catchAsync(async (req, res) => {
    const { phone } = req.validatedQuery as { phone: string };
    const data = await this.service.findByOwnerPhone(phone);
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminOwnerProductCreateBodyType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.create(req.body, media, req.userId!);
    res.status(201).json(ApiResponse.success(data, "محصول با موفقیت ایجاد شد"));
  });

  update = catchAsync<AdminOwnerProductUpdateBodyType>(async (req, res) => {
    const data = await this.service.update(AdminUtils.parseId(req), req.body, req.userId!);
    res.json(ApiResponse.success(data, "محصول به‌روزرسانی شد"));
  });

  addMedia = catchAsync(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.addMedia(AdminUtils.parseId(req), media);
    res.json(ApiResponse.success(data, "تصاویر محصول به‌روزرسانی شد"));
  });

  removeMedia = catchAsync(async (req, res) => {
    const data = await this.service.removeMedia(AdminUtils.parseId(req), Number(req.params.mediaId));
    res.json(ApiResponse.success(data, "تصویر حذف شد"));
  });

  setCover = catchAsync(async (req, res) => {
    const data = await this.service.setCover(AdminUtils.parseId(req), Number(req.params.mediaId));
    res.json(ApiResponse.success(data, "کاور به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(AdminUtils.parseId(req));
    res.json(ApiResponse.success(data, "محصول حذف شد"));
  });
}

export const adminOwnerProductController = new AdminOwnerProductController(adminOwnerProductService, fileHelpers);
