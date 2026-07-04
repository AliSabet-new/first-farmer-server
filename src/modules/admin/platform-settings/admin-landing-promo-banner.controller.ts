import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  AdminLandingPromoBannerService,
  adminLandingPromoBannerService,
} from "@modules/admin/platform-settings/admin-landing-promo-banner.service";
import type { AdminLandingPromoBannerBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminLandingPromoBannerController {
  constructor(
    private readonly service: AdminLandingPromoBannerService,
    private readonly files: FileHelpers,
  ) {}

  list = catchAsync(async (_req, res) => {
    const data = await this.service.list();
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminLandingPromoBannerBodyType>(async (req, res) => {
    const imagePath = this.files.getFileByField(req, "image")?.path ?? "";
    const data = await this.service.create(req.userId!, req.body, imagePath);
    res.status(201).json(ApiResponse.success(data, "بنر دعوت اضافه شد"));
  });

  update = catchAsync<AdminLandingPromoBannerBodyType>(async (req, res) => {
    const imagePath = this.files.getFileByField(req, "image")?.path;
    const data = await this.service.update(req.userId!, req.params.itemId, req.body, imagePath);
    res.json(ApiResponse.success(data, "بنر دعوت به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, req.params.itemId);
    res.json(ApiResponse.success(data, "بنر دعوت حذف شد"));
  });
}

export const adminLandingPromoBannerController = new AdminLandingPromoBannerController(
  adminLandingPromoBannerService,
  fileHelpers,
);

export const adminLandingPromoBannerImageUpload = uploadMiddleware.single(
  "image",
  {
    destination: "./public/landing-promo-banners",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 85, resize: IMAGE_SIZES.LARGE },
);
