import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  AdminLandingBannerService,
  adminLandingBannerService,
} from "@modules/admin/platform-settings/admin-landing-banner.service";
import type { AdminLandingBannerBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminLandingBannerController {
  constructor(
    private readonly service: AdminLandingBannerService,
    private readonly files: FileHelpers,
  ) {}

  list = catchAsync(async (_req, res) => {
    const data = await this.service.list();
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminLandingBannerBodyType>(async (req, res) => {
    const imagePath = this.files.getFileByField(req, "image")?.path ?? "";
    const data = await this.service.create(req.userId!, req.body, imagePath);
    res.status(201).json(ApiResponse.success(data, "بنر اضافه شد"));
  });

  update = catchAsync<AdminLandingBannerBodyType>(async (req, res) => {
    const imagePath = this.files.getFileByField(req, "image")?.path;
    const data = await this.service.update(req.userId!, req.params.itemId, req.body, imagePath);
    res.json(ApiResponse.success(data, "بنر به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, req.params.itemId);
    res.json(ApiResponse.success(data, "بنر حذف شد"));
  });
}

export const adminLandingBannerController = new AdminLandingBannerController(
  adminLandingBannerService,
  fileHelpers,
);

export const adminLandingBannerImageUpload = uploadMiddleware.single(
  "image",
  {
    destination: "./public/landing-banners",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 100, resize: IMAGE_SIZES.LANDING_BANNER, preserveGif: true },
);
