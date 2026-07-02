import { ApiResponse, AppError, catchAsync } from "@/core";
import { ErrorDefinitions } from "@/common";

import {
  PUBLIC_PLATFORM_SETTING_KEYS,
  type PlatformSettingKey,
} from "@modules/platform-settings/platform-settings.registry";
import {
  PlatformSettingsService,
  platformSettingsServiceInstance,
} from "@modules/platform-settings/platform-settings.service";

export class PlatformSettingsController {
  constructor(private readonly service: PlatformSettingsService) {}

  getPublic = catchAsync(async (req, res) => {
    const key = req.params.key as PlatformSettingKey;
    if (!PUBLIC_PLATFORM_SETTING_KEYS.includes(key)) {
      throw new AppError(...ErrorDefinitions.Resource.NotFound);
    }

    const record = await this.service.getPublicRecord(key);
    res.json(ApiResponse.success(record));
  });

  listPublicKeys = catchAsync(async (_req, res) => {
    res.json(ApiResponse.success({ keys: PUBLIC_PLATFORM_SETTING_KEYS }));
  });
}

export const platformSettingsControllerInstance = new PlatformSettingsController(platformSettingsServiceInstance);
