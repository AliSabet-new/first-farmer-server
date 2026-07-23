import crypto from "crypto";

import { AppError } from "@/core";
import {
  LandingBannerItemSchema,
  LandingBannersSettingsSchema,
  parsePlatformSettingValue,
  type LandingBannerItem,
} from "@modules/platform-settings/platform-settings.registry";
import { PlatformSettingsService, platformSettingsServiceInstance } from "@modules/platform-settings/platform-settings.service";
import { deleteLandingBannerImageFile } from "@modules/admin/platform-settings/landing-banner-image.utils";

import type { AdminLandingBannerBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

function newBannerId() {
  return crypto.randomBytes(8).toString("hex");
}

export class AdminLandingBannerService {
  constructor(private readonly settings: PlatformSettingsService) {}

  async list() {
    const record = await this.settings.getRecord("landing_banners");
    const parsed = parsePlatformSettingValue("landing_banners", record.value);
    return {
      ...record,
      value: {
        items: [...parsed.items].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
      },
    };
  }

  async create(adminUserId: number, data: AdminLandingBannerBodyType, imagePath: string) {
    if (!imagePath) throw new AppError("تصویر بنر الزامی است.", 400);

    const record = await this.settings.getRecord("landing_banners");
    const current = parsePlatformSettingValue("landing_banners", record.value);

    const item = LandingBannerItemSchema.parse({
      id: newBannerId(),
      title: data.title ?? null,
      imagePath,
      linkUrl: data.linkUrl ?? null,
      linkTargetType: data.linkTargetType ?? null,
      linkTargetId: data.linkTargetId ?? null,
      sortOrder: data.sortOrder ?? current.items.length,
      isActive: data.isActive ?? true,
      startsAt: data.startsAt ?? null,
      endsAt: data.endsAt ?? null,
    });

    const next = LandingBannersSettingsSchema.parse({ items: [...current.items, item] });
    return this.settings.replace("landing_banners", next, adminUserId);
  }

  async update(adminUserId: number, itemId: string, data: AdminLandingBannerBodyType, imagePath?: string) {
    const record = await this.settings.getRecord("landing_banners");
    const current = parsePlatformSettingValue("landing_banners", record.value);
    const index = current.items.findIndex((item) => item.id === itemId);

    if (index < 0) throw new AppError("بنر یافت نشد.", 404);

    const existing = current.items[index]!;
    const nextImagePath = imagePath ?? existing.imagePath;
    const updated: LandingBannerItem = LandingBannerItemSchema.parse({
      ...existing,
      title: data.title !== undefined ? data.title : existing.title,
      imagePath: nextImagePath,
      linkUrl: data.linkUrl !== undefined ? data.linkUrl : existing.linkUrl,
      linkTargetType: data.linkTargetType !== undefined ? data.linkTargetType : existing.linkTargetType,
      linkTargetId: data.linkTargetId !== undefined ? data.linkTargetId : existing.linkTargetId,
      sortOrder: data.sortOrder !== undefined ? data.sortOrder : existing.sortOrder,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
      startsAt: data.startsAt !== undefined ? data.startsAt : existing.startsAt,
      endsAt: data.endsAt !== undefined ? data.endsAt : existing.endsAt,
    });

    const items = [...current.items];
    items[index] = updated;

    const next = LandingBannersSettingsSchema.parse({ items });
    const saved = await this.settings.replace("landing_banners", next, adminUserId);

    if (imagePath && imagePath !== existing.imagePath) {
      deleteLandingBannerImageFile(existing.imagePath);
    }

    return saved;
  }

  async remove(adminUserId: number, itemId: string) {
    const record = await this.settings.getRecord("landing_banners");
    const current = parsePlatformSettingValue("landing_banners", record.value);
    const existing = current.items.find((item) => item.id === itemId);
    if (!existing) throw new AppError("بنر یافت نشد.", 404);

    const items = current.items.filter((item) => item.id !== itemId);
    const next = LandingBannersSettingsSchema.parse({ items });
    await this.settings.replace("landing_banners", next, adminUserId);
    deleteLandingBannerImageFile(existing.imagePath);
    return { itemId, deleted: true };
  }
}

export const adminLandingBannerService = new AdminLandingBannerService(platformSettingsServiceInstance);
