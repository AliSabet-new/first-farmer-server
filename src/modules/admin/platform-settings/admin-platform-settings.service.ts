import {
  PlatformSettingsService,
  platformSettingsServiceInstance,
} from "@modules/platform-settings/platform-settings.service";
import type { PlatformSettingKey } from "@modules/platform-settings/platform-settings.registry";

export class AdminPlatformSettingsService {
  constructor(private readonly settings: PlatformSettingsService) {}

  list() {
    return this.settings.list();
  }

  findOne(key: PlatformSettingKey) {
    return this.settings.getRecord(key);
  }

  update(key: PlatformSettingKey, value: Record<string, unknown>, updatedBy: number) {
    return this.settings.update(key, value, updatedBy);
  }
}

export const adminPlatformSettingsService = new AdminPlatformSettingsService(platformSettingsServiceInstance);
