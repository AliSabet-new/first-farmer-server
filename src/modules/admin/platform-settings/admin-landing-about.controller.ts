import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  AdminLandingAboutService,
  adminLandingAboutService,
} from "@modules/admin/platform-settings/admin-landing-about.service";
import type { AdminLandingAboutBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminLandingAboutController {
  constructor(
    private readonly service: AdminLandingAboutService,
    private readonly files: FileHelpers,
  ) {}

  get = catchAsync(async (_req, res) => {
    const data = await this.service.get();
    res.json(ApiResponse.success(data));
  });

  update = catchAsync<AdminLandingAboutBodyType>(async (req, res) => {
    const outerImagePath = this.files.getFileByField(req, "image")?.path;
    const data = await this.service.update(req.userId!, req.body, outerImagePath);
    res.json(ApiResponse.success(data, "معرفی صفحه اصلی به‌روزرسانی شد"));
  });
}

export const adminLandingAboutController = new AdminLandingAboutController(
  adminLandingAboutService,
  fileHelpers,
);

export const adminLandingAboutImageUpload = uploadMiddleware.single(
  "image",
  {
    destination: "./public/landing-about",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "original", enabled: true },
);
