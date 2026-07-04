import { AppError } from "@/core";
import {
  LandingAboutSettingsSchema,
  parsePlatformSettingValue,
  type LandingAboutSettings,
} from "@modules/platform-settings/platform-settings.registry";
import {
  PlatformSettingsService,
  platformSettingsServiceInstance,
} from "@modules/platform-settings/platform-settings.service";

import type { AdminLandingAboutBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminLandingAboutService {
  constructor(private readonly settings: PlatformSettingsService) {}

  async get() {
    return this.settings.getRecord("landing_about");
  }

  async update(adminUserId: number, data: AdminLandingAboutBodyType, outerImagePath?: string) {
    const record = await this.settings.getRecord("landing_about");
    const current = parsePlatformSettingValue("landing_about", record.value);

    const next: LandingAboutSettings = LandingAboutSettingsSchema.parse({
      ...current,
      isActive: data.isActive !== undefined ? data.isActive : current.isActive,
      outerImagePath:
        outerImagePath ??
        (data.outerImagePath !== undefined ? data.outerImagePath : current.outerImagePath),
      title: data.title !== undefined ? data.title : current.title,
      subtitle: data.subtitle !== undefined ? data.subtitle : current.subtitle,
      body: data.body !== undefined ? data.body : current.body,
      startsAt: data.startsAt !== undefined ? data.startsAt : current.startsAt,
      endsAt: data.endsAt !== undefined ? data.endsAt : current.endsAt,
    });

    const hasOuterImage = Boolean(next.outerImagePath?.trim());
    const hasText = Boolean(next.title?.trim() || next.subtitle?.trim() || next.body?.trim());

    if (!hasOuterImage && !hasText) {
      throw new AppError("حداقل تصویر بیرونی یا متن معرفی الزامی است.", 400);
    }

    return this.settings.replace("landing_about", next, adminUserId);
  }
}

export const adminLandingAboutService = new AdminLandingAboutService(platformSettingsServiceInstance);
