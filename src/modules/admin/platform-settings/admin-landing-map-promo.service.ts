import { AppError } from "@/core";
import {
  LandingMapPromoSettingsSchema,
  parsePlatformSettingValue,
  type LandingMapPromoSettings,
} from "@modules/platform-settings/platform-settings.registry";
import {
  PlatformSettingsService,
  platformSettingsServiceInstance,
} from "@modules/platform-settings/platform-settings.service";

import type { AdminLandingMapPromoBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

export class AdminLandingMapPromoService {
  constructor(private readonly settings: PlatformSettingsService) {}

  async get() {
    return this.settings.getRecord("landing_map_promo");
  }

  async update(adminUserId: number, data: AdminLandingMapPromoBodyType, imagePath?: string) {
    const record = await this.settings.getRecord("landing_map_promo");
    const current = parsePlatformSettingValue("landing_map_promo", record.value);

    const next: LandingMapPromoSettings = LandingMapPromoSettingsSchema.parse({
      ...current,
      isActive: data.isActive !== undefined ? data.isActive : current.isActive,
      imagePath: imagePath ?? (data.imagePath !== undefined ? data.imagePath : current.imagePath),
      linkUrl: data.linkUrl !== undefined ? data.linkUrl : current.linkUrl,
      ctaLabel: data.ctaLabel !== undefined ? data.ctaLabel : current.ctaLabel,
      badgeLabel: data.badgeLabel !== undefined ? data.badgeLabel : current.badgeLabel,
      startsAt: data.startsAt !== undefined ? data.startsAt : current.startsAt,
      endsAt: data.endsAt !== undefined ? data.endsAt : current.endsAt,
    });

    if (!next.imagePath?.trim()) {
      throw new AppError("تصویر یا گیف نقشه الزامی است.", 400);
    }

    return this.settings.replace("landing_map_promo", next, adminUserId);
  }
}

export const adminLandingMapPromoService = new AdminLandingMapPromoService(platformSettingsServiceInstance);
