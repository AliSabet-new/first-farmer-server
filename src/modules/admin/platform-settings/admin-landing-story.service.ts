import crypto from "crypto";

import { AppError } from "@/core";
import {
  LandingStoriesSettingsSchema,
  LandingStoryItemSchema,
  parsePlatformSettingValue,
  type LandingStoryItem,
} from "@modules/platform-settings/platform-settings.registry";
import { PlatformSettingsService, platformSettingsServiceInstance } from "@modules/platform-settings/platform-settings.service";
import { videoServiceInstance, VideoService } from "@modules/video/video.service";

import type {
  AdminLandingStoryBodyType,
  AdminLandingStoryUpdateType,
} from "@modules/admin/platform-settings/admin-platform-settings.dto";

const MAX_LANDING_STORIES = 8;
const VIDEO_LOOKUP_LIMIT = 80;

function newStoryId() {
  return crypto.randomBytes(8).toString("hex");
}

function storyVideoIds(item: LandingStoryItem) {
  return item.videoPublicIds;
}

export class AdminLandingStoryService {
  constructor(
    private readonly settings: PlatformSettingsService,
    private readonly videos: VideoService,
  ) {}

  private async loadItems() {
    const record = await this.settings.getRecord("landing_stories");
    const parsed = parsePlatformSettingValue("landing_stories", record.value);
    return { record, items: parsed.items };
  }

  private async hydrate(items: LandingStoryItem[]) {
    const ids = items.flatMap(storyVideoIds);
    const videos = await this.videos.listByPublicIds(ids, VIDEO_LOOKUP_LIMIT);
    const byId = new Map(videos.map((video) => [video.publicId, video]));
    return [...items]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
      .map((item) => ({
        ...item,
        videos: storyVideoIds(item).map((id) => byId.get(id) ?? null),
      }));
  }

  async list() {
    const { record, items } = await this.loadItems();
    return {
      ...record,
      value: { items: await this.hydrate(items) },
    };
  }

  private async requireVideos(publicIds: string[]) {
    const unique = [...new Set(publicIds)];
    if (unique.length !== publicIds.length) {
      throw new AppError("یک ویدیو را دو بار در یک استوری نگذارید.", 400);
    }
    const found = await this.videos.listByPublicIds(unique, VIDEO_LOOKUP_LIMIT);
    if (found.length !== unique.length) {
      throw new AppError("یکی از ویدیوها پیدا نشد. دوباره بارگذاری کنید.", 400);
    }
  }

  private assertNotUsedElsewhere(items: LandingStoryItem[], publicIds: string[], exceptId?: string) {
    const taken = new Set(
      items.filter((item) => item.id !== exceptId).flatMap(storyVideoIds),
    );
    if (publicIds.some((id) => taken.has(id))) {
      throw new AppError("این ویدیو قبلاً در استوری دیگری است.", 400);
    }
  }

  async create(adminUserId: number, data: AdminLandingStoryBodyType) {
    const { items } = await this.loadItems();
    if (items.length >= MAX_LANDING_STORIES) {
      throw new AppError("حداکثر ۸ استوری می‌توانید بگذارید.", 400);
    }
    await this.requireVideos(data.videoPublicIds);
    this.assertNotUsedElsewhere(items, data.videoPublicIds);

    const item = LandingStoryItemSchema.parse({
      id: newStoryId(),
      title: data.title,
      videoPublicIds: data.videoPublicIds,
      linkUrl: null,
      sortOrder: data.sortOrder ?? items.length,
      isActive: data.isActive ?? true,
    });

    const next = LandingStoriesSettingsSchema.parse({ items: [...items, item] });
    await this.settings.replace("landing_stories", next, adminUserId);
    return this.list();
  }

  async update(adminUserId: number, itemId: string, data: AdminLandingStoryUpdateType) {
    const { items } = await this.loadItems();
    const index = items.findIndex((item) => item.id === itemId);
    if (index < 0) throw new AppError("استوری یافت نشد.", 404);

    const existing = items[index]!;
    const videoPublicIds = data.videoPublicIds ?? storyVideoIds(existing);
    await this.requireVideos(videoPublicIds);
    this.assertNotUsedElsewhere(items, videoPublicIds, itemId);

    const updated = LandingStoryItemSchema.parse({
      ...existing,
      title: data.title ?? existing.title,
      videoPublicIds,
      linkUrl: null,
      sortOrder: data.sortOrder ?? existing.sortOrder,
      isActive: data.isActive ?? existing.isActive,
    });

    const nextItems = [...items];
    nextItems[index] = updated;
    const next = LandingStoriesSettingsSchema.parse({ items: nextItems });
    await this.settings.replace("landing_stories", next, adminUserId);
    return this.list();
  }

  async remove(adminUserId: number, itemId: string) {
    const { items } = await this.loadItems();
    if (!items.some((item) => item.id === itemId)) throw new AppError("استوری یافت نشد.", 404);

    const next = LandingStoriesSettingsSchema.parse({
      items: items.filter((item) => item.id !== itemId),
    });
    await this.settings.replace("landing_stories", next, adminUserId);
    return this.list();
  }
}

export const adminLandingStoryService = new AdminLandingStoryService(
  platformSettingsServiceInstance,
  videoServiceInstance,
);
