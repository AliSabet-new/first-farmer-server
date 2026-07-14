import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import {
  AdminClassifiedListingService,
  adminClassifiedListingService,
} from "@modules/admin/classified-listings/admin-classified-listing.service";

import type {
  AdminClassifiedCreateBodyType,
  AdminClassifiedListQueryType,
  AdminClassifiedUpdateBodyType,
} from "@modules/admin/classified-listings/admin-classified-listing.dto";

export class AdminClassifiedListingController {
  constructor(
    private readonly service: AdminClassifiedListingService,
    private readonly files: FileHelpers,
  ) {}

  find = catchAsync(async (req, res) => {
    const query = req.validatedQuery as AdminClassifiedListQueryType;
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

  create = catchAsync<AdminClassifiedCreateBodyType>(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.create(req.body, media, req.userId!);
    res.status(201).json(ApiResponse.success(data, "آگهی با موفقیت ایجاد شد"));
  });

  update = catchAsync<AdminClassifiedUpdateBodyType>(async (req, res) => {
    const data = await this.service.update(AdminUtils.parseId(req), req.body, req.userId!);
    res.json(ApiResponse.success(data, "آگهی به‌روزرسانی شد"));
  });

  addMedia = catchAsync(async (req, res) => {
    const media = this.files.getFilesByField(req, "media").map((f) => f.path);
    const data = await this.service.addMedia(AdminUtils.parseId(req), media);
    res.json(ApiResponse.success(data, "تصاویر آگهی به‌روزرسانی شد"));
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
    res.json(ApiResponse.success(data, "آگهی حذف شد"));
  });
}

export const adminClassifiedListingController = new AdminClassifiedListingController(
  adminClassifiedListingService,
  fileHelpers,
);
