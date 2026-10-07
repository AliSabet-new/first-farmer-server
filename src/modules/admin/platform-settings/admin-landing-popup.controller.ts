import { FileHelpers, fileHelpers, IMAGE_SIZES } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  AdminLandingPopupService,
  adminLandingPopupService,
} from "@modules/admin/platform-settings/admin-landing-popup.service";
import type { AdminLandingPopupBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminLandingPopupController {
  constructor(
    private readonly service: AdminLandingPopupService,
    private readonly files: FileHelpers,
  ) {}

  list = catchAsync(async (_req, res) => {
    const data = await this.service.list();
    res.json(ApiResponse.success(data));
  });

  create = catchAsync<AdminLandingPopupBodyType>(async (req, res) => {
    const imagePath = this.files.getFileByField(req, "image")?.path ?? "";
    const data = await this.service.create(req.userId!, req.body, imagePath);
    res.status(201).json(ApiResponse.success(data, "پاپ‌آپ اضافه شد"));
  });

  update = catchAsync<AdminLandingPopupBodyType>(async (req, res) => {
    const imagePath = this.files.getFileByField(req, "image")?.path;
    const data = await this.service.update(req.userId!, req.params.itemId, req.body, imagePath);
    res.json(ApiResponse.success(data, "پاپ‌آپ به‌روزرسانی شد"));
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.userId!, req.params.itemId);
    res.json(ApiResponse.success(data, "پاپ‌آپ حذف شد"));
  });
}

export const adminLandingPopupController = new AdminLandingPopupController(
  adminLandingPopupService,
  fileHelpers,
);

export const adminLandingPopupImageUpload = uploadMiddleware.single(
  "image",
  {
    destination: "./public/landing-popups",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 90, resize: IMAGE_SIZES.LANDING_POPUP, preserveGif: true },
);
