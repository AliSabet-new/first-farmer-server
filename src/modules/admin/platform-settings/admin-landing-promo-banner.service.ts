import crypto from "crypto";

import { AppError } from "@/core";
import {
  LandingPromoBannerItemSchema,
  LandingPromoBannersSettingsSchema,
  parsePlatformSettingValue,
  type LandingPromoBannerItem,
} from "@modules/platform-settings/platform-settings.registry";
import {
  PlatformSettingsService,
  platformSettingsServiceInstance,
} from "@modules/platform-settings/platform-settings.service";
import { deleteLandingBannerImageFile } from "@modules/admin/platform-settings/landing-banner-image.utils";

import type { AdminLandingPromoBannerBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

function newPromoBannerId() {
  return crypto.randomBytes(8).toString("hex");
}

function parseContentLines(content?: string): string[] | undefined {
  if (content === undefined) return undefined;

  const lines = content
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new AppError("متن بنر باید حداقل یک خط داشته باشد.", 400);
  }

  return lines;
}

export class AdminLandingPromoBannerService {
  constructor(private readonly settings: PlatformSettingsService) {}

  async list() {
    const record = await this.settings.getRecord("landing_promo_banners");
    const parsed = parsePlatformSettingValue("landing_promo_banners", record.value);
    return {
      ...record,
      value: {
        items: [...parsed.items].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
      },
    };
  }

  async create(adminUserId: number, data: AdminLandingPromoBannerBodyType, imagePath: string) {
    if (!imagePath) throw new AppError("تصویر بنر الزامی است.", 400);

    const contentLines = parseContentLines(data.content);
    if (!contentLines) throw new AppError("متن بنر الزامی است.", 400);

    const record = await this.settings.getRecord("landing_promo_banners");
    const current = parsePlatformSettingValue("landing_promo_banners", record.value);

    const item = LandingPromoBannerItemSchema.parse({
      id: newPromoBannerId(),
      imagePath,
      badgeLabel: data.badgeLabel ?? "همراه شو",
      contentLines,
      highlightText: data.highlightText ?? null,
      linkUrl: data.linkUrl ?? null,
      ctaLabel: data.ctaLabel ?? null,
      sortOrder: data.sortOrder ?? current.items.length,
      isActive: data.isActive ?? true,
      startsAt: data.startsAt ?? null,
      endsAt: data.endsAt ?? null,
    });

    const next = LandingPromoBannersSettingsSchema.parse({ items: [...current.items, item] });
    return this.settings.replace("landing_promo_banners", next, adminUserId);
  }

  async update(
    adminUserId: number,
    itemId: string,
    data: AdminLandingPromoBannerBodyType,
    imagePath?: string,
  ) {
    const record = await this.settings.getRecord("landing_promo_banners");
    const current = parsePlatformSettingValue("landing_promo_banners", record.value);
    const index = current.items.findIndex((item) => item.id === itemId);

    if (index < 0) throw new AppError("بنر یافت نشد.", 404);

    const existing = current.items[index]!;
    const contentLines = parseContentLines(data.content) ?? existing.contentLines;
    const nextImagePath = imagePath ?? existing.imagePath;

    const updated: LandingPromoBannerItem = LandingPromoBannerItemSchema.parse({
      ...existing,
      imagePath: nextImagePath,
      badgeLabel: data.badgeLabel !== undefined ? data.badgeLabel : existing.badgeLabel,
      contentLines,
      highlightText: data.highlightText !== undefined ? data.highlightText : existing.highlightText,
      linkUrl: data.linkUrl !== undefined ? data.linkUrl : existing.linkUrl,
      ctaLabel: data.ctaLabel !== undefined ? data.ctaLabel : existing.ctaLabel,
      sortOrder: data.sortOrder !== undefined ? data.sortOrder : existing.sortOrder,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
      startsAt: data.startsAt !== undefined ? data.startsAt : existing.startsAt,
      endsAt: data.endsAt !== undefined ? data.endsAt : existing.endsAt,
    });

    const items = [...current.items];
    items[index] = updated;

    const next = LandingPromoBannersSettingsSchema.parse({ items });
    const saved = await this.settings.replace("landing_promo_banners", next, adminUserId);

    if (imagePath && imagePath !== existing.imagePath) {
      deleteLandingBannerImageFile(existing.imagePath);
    }

    return saved;
  }

  async remove(adminUserId: number, itemId: string) {
    const record = await this.settings.getRecord("landing_promo_banners");
    const current = parsePlatformSettingValue("landing_promo_banners", record.value);
    const existing = current.items.find((item) => item.id === itemId);
    if (!existing) throw new AppError("بنر یافت نشد.", 404);

    const items = current.items.filter((item) => item.id !== itemId);
    const next = LandingPromoBannersSettingsSchema.parse({ items });
    await this.settings.replace("landing_promo_banners", next, adminUserId);
    deleteLandingBannerImageFile(existing.imagePath);
    return { itemId, deleted: true };
  }
}

export const adminLandingPromoBannerService = new AdminLandingPromoBannerService(
  platformSettingsServiceInstance,
);
