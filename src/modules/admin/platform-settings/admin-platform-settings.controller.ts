import { ApiResponse, catchAsync } from "@/core";

import {
  AdminPlatformSettingsService,
  adminPlatformSettingsService,
} from "@modules/admin/platform-settings/admin-platform-settings.service";
import type { PlatformSettingKey } from "@modules/platform-settings/platform-settings.registry";

export class AdminPlatformSettingsController {
  constructor(private readonly service: AdminPlatformSettingsService) {}

  list = catchAsync(async (_req, res) => {
    const data = await this.service.list();
    res.json(ApiResponse.success(data));
  });

  findOne = catchAsync(async (req, res) => {
    const key = req.params.key as PlatformSettingKey;
    const data = await this.service.findOne(key);
    res.json(ApiResponse.success(data));
  });

  update = catchAsync(async (req, res) => {
    const key = req.params.key as PlatformSettingKey;
    const data = await this.service.update(key, req.body, req.userId!);
    res.json(ApiResponse.success(data, "تنظیمات به‌روزرسانی شد"));
  });
}

export const adminPlatformSettingsController = new AdminPlatformSettingsController(adminPlatformSettingsService);
