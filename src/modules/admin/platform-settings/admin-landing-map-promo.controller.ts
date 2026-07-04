import { FileHelpers, fileHelpers } from "@/common";
import { ApiResponse, catchAsync } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import {
  AdminLandingMapPromoService,
  adminLandingMapPromoService,
} from "@modules/admin/platform-settings/admin-landing-map-promo.service";
import type { AdminLandingMapPromoBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminLandingMapPromoController {
  constructor(
    private readonly service: AdminLandingMapPromoService,
    private readonly files: FileHelpers,
  ) {}

  get = catchAsync(async (_req, res) => {
    const data = await this.service.get();
    res.json(ApiResponse.success(data));
  });

  update = catchAsync<AdminLandingMapPromoBodyType>(async (req, res) => {
    const imagePath = this.files.getFileByField(req, "image")?.path;
    const data = await this.service.update(req.userId!, req.body, imagePath);
    res.json(ApiResponse.success(data, "بنر نقشه به‌روزرسانی شد"));
  });
}

export const adminLandingMapPromoController = new AdminLandingMapPromoController(
  adminLandingMapPromoService,
  fileHelpers,
);

export const adminLandingMapPromoImageUpload = uploadMiddleware.single(
  "image",
  {
    destination: "./public/landing-map-promo",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "original", enabled: true },
);
