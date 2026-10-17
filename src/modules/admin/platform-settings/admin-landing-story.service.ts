import crypto from "crypto";

import { AppError } from "@/core";
import {
  LANDING_STORY_IMAGE_SECONDS,
  LandingStoriesSettingsSchema,
  LandingStoryItemSchema,
  parsePlatformSettingValue,
  type LandingStoryItem,
} from "@modules/platform-settings/platform-settings.registry";
import { PlatformSettingsService, platformSettingsServiceInstance } from "@modules/platform-settings/platform-settings.service";
import { videoServiceInstance, VideoService } from "@modules/video/video.service";
import {
  resolveStoryAttachments,
  searchStoryAttachments,
  storyLinkKey,
  type StoryAttachmentKind,
} from "@modules/landing/landing-story-link";

import type {
  AdminLandingStoryBodyType,
  AdminLandingStoryClipType,
  AdminLandingStoryUpdateType,
} from "@modules/admin/platform-settings/admin-platform-settings.dto";

const MAX_LANDING_STORIES = 8;
const VIDEO_LOOKUP_LIMIT = 80;

function newStoryId() {
  return crypto.randomBytes(8).toString("hex");
}

type StoryClip = LandingStoryItem["clips"][number];
type StoryClipLink = StoryClip["links"][number];

function storyVideoIds(clips: StoryClip[]) {
  return clips.flatMap((clip) => (clip.kind === "video" ? [clip.videoPublicId] : []));
}

function storyLinks(clips: StoryClip[]) {
  return clips.flatMap((clip) => clip.links);
}

function cleanImageUrl(value: string) {
  const trimmed = value.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError("آدرس تصویر معتبر نیست.", 400);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new AppError("آدرس تصویر معتبر نیست.", 400);
  }
  return parsed.toString();
}

function cleanCaption(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function cleanLinks(links: StoryClipLink[] | undefined) {
  const unique: StoryClipLink[] = [];
  for (const link of links ?? []) {
    if (unique.some((entry) => entry.kind === link.kind && entry.id === link.id)) continue;
    unique.push({ kind: link.kind, id: link.id });
  }
  return unique;
}

function clipFromBody(clip: AdminLandingStoryClipType): StoryClip {
  const extras = { caption: cleanCaption(clip.caption), links: cleanLinks(clip.links) };
  return clip.kind === "image"
    ? { kind: "image", imageUrl: cleanImageUrl(clip.imageUrl), ...extras }
    : { kind: "video", videoPublicId: clip.videoPublicId, ...extras };
}

function clipsFromBody(
  data: { clips?: AdminLandingStoryClipType[]; videoPublicIds?: string[] },
  fallback?: StoryClip[],
): StoryClip[] {
  if (data.clips) return data.clips.map(clipFromBody);
  if (data.videoPublicIds) {
    return data.videoPublicIds.map((videoPublicId) => {
      const kept = fallback?.find((clip) => clip.kind === "video" && clip.videoPublicId === videoPublicId);
      return kept ?? { kind: "video" as const, videoPublicId, caption: null, links: [] };
    });
  }
  if (fallback) return fallback;
  throw new AppError("حداقل یک ویدیو یا تصویر لازم است.", 400);
}

function cleanStoryLink(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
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
    const ids = items.flatMap((item) => storyVideoIds(item.clips));
    const [videos, cards] = await Promise.all([
      this.videos.listByPublicIds(ids, VIDEO_LOOKUP_LIMIT),
      resolveStoryAttachments(items.flatMap((item) => storyLinks(item.clips))),
    ]);
    const byId = new Map(videos.map((video) => [video.publicId, video]));
    return [...items]
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
      .map((item) => ({
        ...item,
        clips: item.clips.map((clip) => {
          const linkCards = clip.links.map((link) => ({
            ...link,
            card: cards.get(storyLinkKey(link)) ?? null,
          }));
          return clip.kind === "image"
            ? { ...clip, linkCards, durationSec: LANDING_STORY_IMAGE_SECONDS }
            : { ...clip, linkCards, video: byId.get(clip.videoPublicId) ?? null };
        }),
      }));
  }

  async searchTargets(kind: StoryAttachmentKind, query?: string) {
    return searchStoryAttachments(kind, query);
  }

  async list() {
    const { record, items } = await this.loadItems();
    return {
      ...record,
      value: { items: await this.hydrate(items) },
    };
  }

  private async requireVideos(publicIds: string[]) {
    if (publicIds.length === 0) return;
    const unique = [...new Set(publicIds)];
    if (unique.length !== publicIds.length) {
      throw new AppError("یک ویدیو را دو بار در یک استوری نگذارید.", 400);
    }
    const found = await this.videos.listByPublicIds(unique, VIDEO_LOOKUP_LIMIT);
    if (found.length !== unique.length) {
      throw new AppError("یکی از ویدیوها پیدا نشد. دوباره بارگذاری کنید.", 400);
    }
  }

  /** Only newly attached items must be public. Items already saved may stay while they are hidden. */
  private async requireLinks(clips: StoryClip[], previous: StoryClip[] = []) {
    const known = new Set(storyLinks(previous).map(storyLinkKey));
    const fresh = storyLinks(clips).filter((link) => !known.has(storyLinkKey(link)));
    if (fresh.length === 0) return;
    const found = await resolveStoryAttachments(fresh);
    if (fresh.some((link) => !found.has(storyLinkKey(link)))) {
      throw new AppError("یکی از موارد پیدا نشد یا هنوز عمومی نیست.", 400);
    }
  }

  private assertNotUsedElsewhere(items: LandingStoryItem[], publicIds: string[], exceptId?: string) {
    const taken = new Set(
      items.filter((item) => item.id !== exceptId).flatMap((item) => storyVideoIds(item.clips)),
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
    const clips = clipsFromBody(data);
    if (clips.length < 1) throw new AppError("حداقل یک ویدیو یا تصویر لازم است.", 400);
    await this.requireVideos(storyVideoIds(clips));
    this.assertNotUsedElsewhere(items, storyVideoIds(clips));
    await this.requireLinks(clips);

    const item = LandingStoryItemSchema.parse({
      id: newStoryId(),
      title: data.title,
      clips,
      linkUrl: cleanStoryLink(data.linkUrl),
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
    const clips = clipsFromBody(data, existing.clips);
    if (clips.length < 1) throw new AppError("حداقل یک ویدیو یا تصویر لازم است.", 400);
    await this.requireVideos(storyVideoIds(clips));
    this.assertNotUsedElsewhere(items, storyVideoIds(clips), itemId);
    await this.requireLinks(clips, existing.clips);

    const updated = LandingStoryItemSchema.parse({
      ...existing,
      title: data.title ?? existing.title,
      clips,
      linkUrl: data.linkUrl !== undefined ? cleanStoryLink(data.linkUrl) : (existing.linkUrl ?? null),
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
