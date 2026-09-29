import crypto from "crypto";

import { AppError } from "@/core";
import {
  LandingPopupItemSchema,
  LandingPopupsSettingsSchema,
  parsePlatformSettingValue,
  type LandingPopupItem,
} from "@modules/platform-settings/platform-settings.registry";
import { PlatformSettingsService, platformSettingsServiceInstance } from "@modules/platform-settings/platform-settings.service";
import { deleteLandingBannerImageFile } from "@modules/admin/platform-settings/landing-banner-image.utils";
import { sanitizePopupCss, stripUnsafePopupHtml } from "@modules/admin/platform-settings/landing-popup-html.utils";

import type { AdminLandingPopupBodyType } from "@modules/admin/platform-settings/admin-platform-settings.dto";

function newPopupId() {
  return crypto.randomBytes(8).toString("hex");
}

export class AdminLandingPopupService {
  constructor(private readonly settings: PlatformSettingsService) {}

  async list() {
    const record = await this.settings.getRecord("landing_popups");
    const parsed = parsePlatformSettingValue("landing_popups", record.value);
    return {
      ...record,
      value: {
        items: [...parsed.items].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)),
      },
    };
  }

  async create(adminUserId: number, data: AdminLandingPopupBodyType, imagePath: string) {
    const html = stripUnsafePopupHtml(data.html);
    const storedImage = imagePath || null;
    if (!storedImage && !html) throw new AppError("تصویر یا HTML پاپ‌آپ الزامی است.", 400);

    const record = await this.settings.getRecord("landing_popups");
    const current = parsePlatformSettingValue("landing_popups", record.value);

    const item = LandingPopupItemSchema.parse({
      id: newPopupId(),
      title: data.title ?? null,
      imagePath: storedImage,
      html,
      htmlCss: html ? sanitizePopupCss(data.htmlCss) : null,
      linkUrl: data.linkUrl ?? null,
      sortOrder: data.sortOrder ?? current.items.length,
      isActive: data.isActive ?? true,
      audience: data.audience ?? "public",
      startsAt: data.startsAt ?? null,
      endsAt: data.endsAt ?? null,
      delaySeconds: data.delaySeconds ?? 1,
      visibleSeconds: data.visibleSeconds ?? 0,
      maxShows: data.maxShows ?? 1,
    });

    const next = LandingPopupsSettingsSchema.parse({ items: [...current.items, item] });
    return this.settings.replace("landing_popups", next, adminUserId);
  }

  async update(adminUserId: number, itemId: string, data: AdminLandingPopupBodyType, imagePath?: string) {
    const record = await this.settings.getRecord("landing_popups");
    const current = parsePlatformSettingValue("landing_popups", record.value);
    const index = current.items.findIndex((item) => item.id === itemId);

    if (index < 0) throw new AppError("پاپ‌آپ یافت نشد.", 404);

    const existing = current.items[index]!;
    const nextImagePath = imagePath || existing.imagePath || null;
    const nextHtml = data.html !== undefined ? stripUnsafePopupHtml(data.html) : (existing.html ?? null);
    if (!nextImagePath && !nextHtml) throw new AppError("تصویر یا HTML پاپ‌آپ الزامی است.", 400);

    const updated: LandingPopupItem = LandingPopupItemSchema.parse({
      ...existing,
      title: data.title !== undefined ? data.title : existing.title,
      imagePath: nextImagePath,
      html: nextHtml,
      htmlCss: nextHtml
        ? data.htmlCss !== undefined
          ? sanitizePopupCss(data.htmlCss)
          : data.html !== undefined
            ? null
            : (existing.htmlCss ?? null)
        : null,
      linkUrl: data.linkUrl !== undefined ? data.linkUrl : existing.linkUrl,
      sortOrder: data.sortOrder !== undefined ? data.sortOrder : existing.sortOrder,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
      audience: data.audience !== undefined ? data.audience : (existing.audience ?? "public"),
      startsAt: data.startsAt !== undefined ? data.startsAt : existing.startsAt,
      endsAt: data.endsAt !== undefined ? data.endsAt : existing.endsAt,
      delaySeconds: data.delaySeconds !== undefined ? data.delaySeconds : existing.delaySeconds,
      visibleSeconds: data.visibleSeconds !== undefined ? data.visibleSeconds : existing.visibleSeconds,
      maxShows: data.maxShows !== undefined ? data.maxShows : existing.maxShows,
    });

    const items = [...current.items];
    items[index] = updated;

    const next = LandingPopupsSettingsSchema.parse({ items });
    const saved = await this.settings.replace("landing_popups", next, adminUserId);

    if (imagePath && imagePath !== existing.imagePath) {
      deleteLandingBannerImageFile(existing.imagePath);
    }

    return saved;
  }

  async remove(adminUserId: number, itemId: string) {
    const record = await this.settings.getRecord("landing_popups");
    const current = parsePlatformSettingValue("landing_popups", record.value);
    const existing = current.items.find((item) => item.id === itemId);
    if (!existing) throw new AppError("پاپ‌آپ یافت نشد.", 404);

    const items = current.items.filter((item) => item.id !== itemId);
    const next = LandingPopupsSettingsSchema.parse({ items });
    await this.settings.replace("landing_popups", next, adminUserId);
    if (existing.imagePath) deleteLandingBannerImageFile(existing.imagePath);
    return { itemId, deleted: true };
  }
}

export const adminLandingPopupService = new AdminLandingPopupService(platformSettingsServiceInstance);
