import { randomUUID } from "crypto";

import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";

import { users, videos } from "@/config";
import { AppError } from "@/core";
import { DBService, dbServiceInstance } from "@/core";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { resolveArvanVodChannelId } from "@/common/constants";
import type { DbOrTx } from "@/common/types/db.types";
import { type WebSocketGateway, webSocketGatewayInstance } from "@/gateway";

import { platformSettingsServiceInstance } from "@modules/platform-settings/platform-settings.service";

import { arvanVodClient, type ArvanVodClient } from "@modules/video/arvan-vod.client";
import { VIDEO_UPLOAD_CHUNK_SIZE, VIDEO_WS_EVENTS } from "@modules/video/video.constants";
import type {
  FinalizeVideoUploadSchemaType,
  InitVideoUploadSchemaType,
  ListVideosQuerySchemaType,
} from "@modules/video/video.dto";
import { DEFAULT_SINGLE_CONVERT_PROFILE, pickSingleConvertProfile } from "@modules/video/video-transcode.utils";
import { tagServiceInstance } from "@modules/tag";
import type { UpdateVideoMetadataSchemaType } from "@modules/video/video.dto";

type VideoRow = typeof videos.$inferSelect;
type VideoEntityType = VideoRow["entityType"];

/** Poll cadence + ceiling while a video transcodes (self-healing status endpoint is the backstop). */
const POLL_INTERVAL_MS = 5_000;
const POLL_MAX_ATTEMPTS = 240; // ~20 minutes

export type PublicVideo = {
  publicId: string;
  title: string | null;
  description: string | null;
  status: VideoRow["status"];
  playerUrl: string | null;
  hlsUrl: string | null;
  mp4Url: string | null;
  thumbnailUrl: string | null;
  durationSec: number | null;
  publishedAt: Date | null;
  viewCount: number;
  tags: { id: number; name: string; slug: string }[];
};

const toPublicVideo = (row: VideoRow, tags: PublicVideo["tags"] = []): PublicVideo => ({
  publicId: row.publicId,
  title: row.title,
  description: row.description ?? null,
  status: row.status,
  playerUrl: row.playerUrl,
  hlsUrl: row.hlsUrl,
  mp4Url: row.mp4Url,
  thumbnailUrl: row.thumbnailUrl,
  durationSec: row.durationSec,
  publishedAt: row.publishedAt ?? null,
  viewCount: row.viewCount ?? 0,
  tags,
});

export class VideoService {
  /** In-memory guard so a single video is polled by at most one loop per process. */
  private readonly polling = new Set<string>();

  constructor(
    private readonly db: DBService,
    private readonly arvan: ArvanVodClient,
    private readonly gateway: WebSocketGateway,
  ) {}

  // ─── Upload lifecycle ──────────────────────────────────────────────────────

  async initUpload(userId: number, data: InitVideoUploadSchemaType, opts?: { isAdmin?: boolean }) {
    if (data.channel === "general" && !opts?.isAdmin) {
      const uploadSettings = await platformSettingsServiceInstance.get("user_video_upload");
      if (!uploadSettings.enabled) {
        throw new AppError("امکان بارگذاری ویدیو توسط کاربران فعلاً غیرفعال است.", 403);
      }
    }

    const channelId = resolveArvanVodChannelId(data.channel);
    if (!channelId) {
      throw new AppError(`کانال ویدیو «${data.channel}» پیکربندی نشده است.`, 503);
    }

    const session = await this.arvan.createUploadSession({
      channelId,
      filename: data.filename,
      filetype: data.filetype,
      size: data.size,
    });

    const publicId = randomUUID();
    const uploadToken = randomUUID();

    await this.db.instance.insert(videos).values({
      publicId,
      userId,
      title: data.title?.trim() || data.filename,
      description: null,
      status: "uploading",
      uploadToken,
      arvanChannelId: channelId,
      arvanFileId: session.fileId,
      arvanUploadUrl: session.uploadUrl,
      sizeBytes: data.size,
      publishedAt: data.channel === "general" ? null : undefined,
    });

    return {
      publicId,
      uploadToken,
      chunkSize: VIDEO_UPLOAD_CHUNK_SIZE,
    };
  }

  /** TUS proxy: read current offset from Arvan for a chunked upload. */
  proxyHead(uploadUrl: string) {
    return this.arvan.headUpload(uploadUrl);
  }

  /** TUS proxy: forward a single chunk to Arvan, returning the new offset. */
  proxyPatch(uploadUrl: string, offset: number, chunk: Buffer) {
    return this.arvan.patchUpload({ uploadUrl, offset, chunk });
  }

  /** Resolves the Arvan upload URL for an active upload token (used by the TUS proxy). */
  async resolveUploadTarget(uploadToken: string) {
    const [row] = await this.db.instance
      .select({ arvanUploadUrl: videos.arvanUploadUrl, status: videos.status })
      .from(videos)
      .where(and(eq(videos.uploadToken, uploadToken), isNull(videos.deletedAt)))
      .limit(1);

    if (!row?.arvanUploadUrl || row.status !== "uploading") {
      throw new AppError("جلسه آپلود معتبر نیست یا منقضی شده است.", 404);
    }

    return { uploadUrl: row.arvanUploadUrl };
  }

  async finalizeUpload(userId: number, publicId: string, opts?: FinalizeVideoUploadSchemaType, access?: { isAdmin?: boolean }) {
    const row = access?.isAdmin
      ? await this.requireOwnedOrAdmin(publicId, { userId, isAdmin: true })
      : await this.requireOwned(userId, publicId);

    if (!row.arvanFileId) throw new AppError("فایل ویدیو یافت نشد.", 400);
    if (row.status === "ready" || row.status === "converting") return toPublicVideo(row);

    await this.assertUploadComplete(row);

    const convertInfo =
      opts?.width && opts?.height ? pickSingleConvertProfile(opts.width, opts.height) : DEFAULT_SINGLE_CONVERT_PROFILE;

    const { videoId } = await this.arvan.createVideo({
      channelId: row.arvanChannelId,
      fileId: row.arvanFileId,
      title: row.title || "video",
      convertInfo,
    });

    await this.db.instance
      .update(videos)
      .set({ arvanVideoId: videoId, status: "converting", updatedAt: new Date() })
      .where(eq(videos.id, row.id));

    this.startPolling(publicId);

    return { ...toPublicVideo(row), status: "converting" as const };
  }

  // ─── Status (self-healing, restart-safe) ────────────────────────────────────

  async getStatus(userId: number, publicId: string, access?: { isAdmin?: boolean }): Promise<PublicVideo> {
    const row = access?.isAdmin
      ? await this.requireOwnedOrAdmin(publicId, { userId, isAdmin: true })
      : await this.requireOwned(userId, publicId);
    const reconciled = await this.ensurePlaybackUrls(await this.reconcile(row));
    const tagMap = await tagServiceInstance.getTagsForVideos([reconciled.id]);
    return toPublicVideo(reconciled, tagMap.get(reconciled.id) ?? []);
  }

  /**
   * Handles an Arvan VOD webhook/callback. Arvan posts a notification when a
   * video's conversion state changes; we look the video up by its Arvan id and
   * reconcile (fetch fresh URLs + thumbnail, persist, push socket event).
   * Returns silently for unknown ids so Arvan always receives 200.
   */
  async handleWebhook(payload: Record<string, unknown>) {
    const arvanVideoId =
      (typeof payload.video_id === "string" && payload.video_id) ||
      (typeof payload.id === "string" && payload.id) ||
      (typeof payload.videoId === "string" && payload.videoId) ||
      null;

    if (!arvanVideoId) return;

    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(and(eq(videos.arvanVideoId, arvanVideoId), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) return;
    await this.reconcile(row);
  }

  /**
   * If a video is still converting, ask Arvan for the live state and persist any
   * transition. This keeps status correct even if the in-process poller was lost
   * to a server restart.
   */
  private async reconcile(row: VideoRow): Promise<VideoRow> {
    if (!row.arvanVideoId) return row;

    const needsRefresh =
      row.status === "converting" || (row.status === "ready" && (!row.hlsUrl || !row.playerUrl || !row.mp4Url));

    if (!needsRefresh) return row;

    let state;
    try {
      state = await this.arvan.getVideo(row.arvanVideoId);
    } catch {
      return row; // transient upstream error — keep current state
    }

    if (state.status === "converting") return row;

    const patch: Partial<VideoRow> =
      state.status === "ready"
        ? {
            status: "ready",
            playerUrl: state.playerUrl,
            hlsUrl: state.hlsUrl,
            mp4Url: state.mp4Url,
            thumbnailUrl: state.thumbnailUrl,
            durationSec: state.durationSec,
            publishedAt: this.resolvePublishedAtOnReady(row),
            updatedAt: new Date(),
          }
        : { status: "failed", updatedAt: new Date() };

    await this.db.instance.update(videos).set(patch).where(eq(videos.id, row.id));

    const next = { ...row, ...patch } as VideoRow;
    this.notify(next);
    return next;
  }

  private resolvePublishedAtOnReady(row: VideoRow) {
    if (row.publishedAt) return row.publishedAt;
    // Listing-attached videos go live when transcoding finishes.
    if (row.entityType !== "NONE") return new Date();
    // General feed videos stay draft until explicit publish (title/description/tags).
    return null;
  }

  private notify(row: VideoRow) {
    const event = row.status === "ready" ? VIDEO_WS_EVENTS.READY : VIDEO_WS_EVENTS.FAILED;
    try {
      this.gateway.emitToUser(String(row.userId), event, toPublicVideo(row));
    } catch {
      // socket layer not ready — client status polling remains the backstop
    }
  }

  private startPolling(publicId: string) {
    if (this.polling.has(publicId)) return;
    this.polling.add(publicId);

    let attempts = 0;
    const tick = async () => {
      attempts += 1;

      const [row] = await this.db.instance
        .select()
        .from(videos)
        .where(and(eq(videos.publicId, publicId), isNull(videos.deletedAt)))
        .limit(1);

      if (!row || row.status !== "converting" || attempts >= POLL_MAX_ATTEMPTS) {
        this.polling.delete(publicId);
        return;
      }

      const next = await this.reconcile(row);
      if (next.status === "converting") {
        setTimeout(() => void tick(), POLL_INTERVAL_MS);
      } else {
        this.polling.delete(publicId);
      }
    };

    setTimeout(() => void tick(), POLL_INTERVAL_MS);
  }

  // ─── Linking to listings (classified / owner product) ───────────────────────

  /**
   * Attaches a user's uploaded video to a listing. Safe no-op when `publicId` is
   * empty, or when the video is already linked to the same entity (e.g. edit save).
   */
  async linkToEntity(
    tx: DbOrTx,
    userId: number,
    publicId: string | undefined | null,
    entityType: Exclude<VideoEntityType, "NONE">,
    entityId: number,
  ) {
    if (!publicId) return;

    const [row] = await tx
      .select()
      .from(videos)
      .where(and(eq(videos.publicId, publicId), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("ویدیوی انتخاب‌شده یافت نشد.", 404);

    if (row.entityType === entityType && row.entityId === entityId) {
      return;
    }

    if (row.entityType !== "NONE" && row.entityId != null) {
      throw new AppError("این ویدیو قبلاً به یک موجودیت متصل شده است.", 409);
    }

    if (row.userId !== userId) {
      throw new AppError("ویدیوی انتخاب‌شده یافت نشد.", 404);
    }

    await tx.update(videos).set({ entityType, entityId, updatedAt: new Date() }).where(eq(videos.id, row.id));
  }

  /**
   * Moves a video from one entity to another.
   * Also used when replacing the intro video on resubmit.
   */
  async transferEntityLink(
    tx: DbOrTx,
    userId: number,
    publicId: string | undefined | null,
    from: { entityType: Exclude<VideoEntityType, "NONE">; entityId: number },
    to: { entityType: Exclude<VideoEntityType, "NONE">; entityId: number },
  ) {
    if (!publicId) return;

    const [row] = await tx
      .select()
      .from(videos)
      .where(and(eq(videos.publicId, publicId), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("ویدیوی انتخاب‌شده یافت نشد.", 404);
    if (row.userId !== userId) throw new AppError("ویدیوی انتخاب‌شده یافت نشد.", 404);

    const alreadyOnTarget = row.entityType === to.entityType && row.entityId === to.entityId;
    if (alreadyOnTarget) return;

    const onSource = row.entityType === from.entityType && row.entityId === from.entityId;
    const unlinked = row.entityType === "NONE" || row.entityId == null;
    if (!onSource && !unlinked) {
      throw new AppError("این ویدیو قبلاً به یک موجودیت دیگر متصل شده است.", 409);
    }

    await tx
      .update(videos)
      .set({ entityType: to.entityType, entityId: to.entityId, updatedAt: new Date() })
      .where(eq(videos.id, row.id));
  }

  /** Detach video from an entity (keeps the upload for reuse / cleanup). */
  async unlinkFromEntity(tx: DbOrTx, entityType: Exclude<VideoEntityType, "NONE">, entityId: number) {
    await tx
      .update(videos)
      .set({ entityType: "NONE", entityId: null, updatedAt: new Date() })
      .where(and(eq(videos.entityType, entityType), eq(videos.entityId, entityId), isNull(videos.deletedAt)));
  }

  /** Public playback lookup for a listing's ready video (null while converting/absent). */
  async getForEntity(entityType: Exclude<VideoEntityType, "NONE">, entityId: number): Promise<PublicVideo | null> {
    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(and(eq(videos.entityType, entityType), eq(videos.entityId, entityId), isNull(videos.deletedAt)))
      .orderBy(desc(videos.id))
      .limit(1);

    if (!row) return null;
    const reconciled = await this.ensurePlaybackUrls(await this.reconcile(row));
    return toPublicVideo(reconciled);
  }

  /** Resolve a profile/listing video by public id without requiring entity linkage. */
  async getOptionalByPublicId(publicId?: string | null): Promise<PublicVideo | null> {
    const trimmed = publicId?.trim();
    if (!trimmed) return null;

    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(and(eq(videos.publicId, trimmed), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) return null;
    const reconciled = await this.ensurePlaybackUrls(await this.reconcile(row));
    return toPublicVideo(reconciled);
  }

  /** Batch lookup: latest video per entity id (for list cards). */
  async getForEntities(entityType: Exclude<VideoEntityType, "NONE">, entityIds: number[]): Promise<Map<number, PublicVideo>> {
    const uniqueIds = [...new Set(entityIds.filter((id) => id > 0))];
    const map = new Map<number, PublicVideo>();
    if (uniqueIds.length === 0) return map;

    const rows = await this.db.instance
      .select()
      .from(videos)
      .where(and(eq(videos.entityType, entityType), inArray(videos.entityId, uniqueIds), isNull(videos.deletedAt)))
      .orderBy(desc(videos.id));

    for (const row of rows) {
      if (row.entityId == null || map.has(row.entityId)) continue;
      map.set(row.entityId, toPublicVideo(row));
    }
    return map;
  }

  /** Backfill / refresh Arvan playback URLs (mp4 + hls + embed) for ready videos. */
  private async ensurePlaybackUrls(row: VideoRow): Promise<VideoRow> {
    if (row.status !== "ready" || !row.arvanVideoId) return row;
    // Also refresh when thumbnail is missing — early ready rows often lack it.
    if (row.mp4Url && row.hlsUrl && row.playerUrl && row.thumbnailUrl) return row;

    let state;
    try {
      state = await this.arvan.getVideo(row.arvanVideoId);
    } catch {
      return row;
    }

    if (state.status !== "ready") return row;

    const patch: Partial<VideoRow> = {
      playerUrl: state.playerUrl ?? row.playerUrl,
      hlsUrl: state.hlsUrl ?? row.hlsUrl,
      mp4Url: state.mp4Url ?? row.mp4Url,
      thumbnailUrl: state.thumbnailUrl ?? row.thumbnailUrl,
      durationSec: state.durationSec ?? row.durationSec,
      updatedAt: new Date(),
    };

    const unchanged =
      patch.playerUrl === row.playerUrl &&
      patch.hlsUrl === row.hlsUrl &&
      patch.mp4Url === row.mp4Url &&
      patch.thumbnailUrl === row.thumbnailUrl &&
      patch.durationSec === row.durationSec;

    if (unchanged) return row;

    await this.db.instance.update(videos).set(patch).where(eq(videos.id, row.id));
    return { ...row, ...patch } as VideoRow;
  }

  /** Entity ids that have a linked VOD row (any non-deleted status). */
  async fetchLinkedEntityIds(entityType: Exclude<VideoEntityType, "NONE">, entityIds: number[], tx: DbOrTx = this.db.instance) {
    const uniqueIds = [...new Set(entityIds.filter((id) => id > 0))];
    const linked = new Set<number>();
    if (uniqueIds.length === 0) return linked;

    const rows = await tx
      .select({ entityId: videos.entityId })
      .from(videos)
      .where(and(eq(videos.entityType, entityType), inArray(videos.entityId, uniqueIds), isNull(videos.deletedAt)));

    for (const row of rows) {
      if (row.entityId != null) linked.add(row.entityId);
    }

    return linked;
  }

  // ─── Listing + management (dashboard) ───────────────────────────────────────

  async listMine(userId: number, query: ListVideosQuerySchemaType) {
    return this.list({ ...query, userId });
  }

  /** Public feed of transcoded videos for the /videos page (general channel only). */
  async listFeed(query: ListVideosQuerySchemaType) {
    const generalChannelId = resolveArvanVodChannelId("general");
    return this.list({
      ...query,
      status: "ready",
      arvanChannelId: generalChannelId || undefined,
      feedOnly: true,
    });
  }

  async getFeedByPublicId(publicId: string) {
    const generalChannelId = resolveArvanVodChannelId("general");
    const now = new Date();

    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(
        and(
          eq(videos.publicId, publicId),
          eq(videos.status, "ready"),
          eq(videos.entityType, "NONE"),
          isNotNull(videos.publishedAt),
          lte(videos.publishedAt, now),
          isNull(videos.deletedAt),
          generalChannelId ? eq(videos.arvanChannelId, generalChannelId) : undefined,
        ),
      )
      .limit(1);

    if (!row) throw new AppError("ویدیو یافت نشد.", 404);

    const reconciled = await this.ensurePlaybackUrls(await this.reconcile(row));
    void this.incrementViewCount(reconciled.id);

    const tagMap = await tagServiceInstance.getTagsForVideos([reconciled.id]);
    return {
      ...toPublicVideo(reconciled, tagMap.get(reconciled.id) ?? []),
      entityType: reconciled.entityType,
      entityId: reconciled.entityId,
      createdAt: reconciled.createdAt,
    };
  }

  /**
   * Public article/blog embed: ready library videos (general channel), including
   * unpublished drafts. Does not require publishedAt and does not bump viewCount.
   */
  async getEmbedByPublicId(publicId: string) {
    const generalChannelId = resolveArvanVodChannelId("general");

    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(
        and(
          eq(videos.publicId, publicId),
          eq(videos.status, "ready"),
          eq(videos.entityType, "NONE"),
          isNull(videos.deletedAt),
          generalChannelId ? eq(videos.arvanChannelId, generalChannelId) : undefined,
        ),
      )
      .limit(1);

    if (!row) throw new AppError("ویدیو یافت نشد.", 404);

    const reconciled = await this.ensurePlaybackUrls(await this.reconcile(row));
    const tagMap = await tagServiceInstance.getTagsForVideos([reconciled.id]);
    return toPublicVideo(reconciled, tagMap.get(reconciled.id) ?? []);
  }

  /**
   * Podcast / article media: any ready library video by publicId (no channel filter).
   * Falls back when the stricter article-embed channel lookup misses.
   */
  async getReadyPlaybackByPublicId(publicId: string) {
    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(
        and(eq(videos.publicId, publicId), eq(videos.status, "ready"), isNull(videos.deletedAt)),
      )
      .limit(1);

    if (!row) throw new AppError("ویدیو یافت نشد.", 404);

    const reconciled = await this.ensurePlaybackUrls(await this.reconcile(row));
    const tagMap = await tagServiceInstance.getTagsForVideos([reconciled.id]);
    return toPublicVideo(reconciled, tagMap.get(reconciled.id) ?? []);
  }

  async getEmbedByPublicIds(publicIds: string[], max = 20) {
    const unique = [...new Set(publicIds)].slice(0, max);
    if (unique.length === 0) return [] as PublicVideo[];

    const generalChannelId = resolveArvanVodChannelId("general");

    const rows = await this.db.instance
      .select()
      .from(videos)
      .where(
        and(
          inArray(videos.publicId, unique),
          eq(videos.status, "ready"),
          eq(videos.entityType, "NONE"),
          isNull(videos.deletedAt),
          generalChannelId ? eq(videos.arvanChannelId, generalChannelId) : undefined,
        ),
      );

    if (rows.length === 0) return [] as PublicVideo[];

    const reconciled = await Promise.all(rows.map(async (row) => this.ensurePlaybackUrls(await this.reconcile(row))));
    const tagMap = await tagServiceInstance.getTagsForVideos(reconciled.map((row) => row.id));

    const byPublicId = new Map(reconciled.map((row) => [row.publicId, toPublicVideo(row, tagMap.get(row.id) ?? [])]));

    // Preserve request order; skip missing ids quietly (caller hydrates per-marker).
    return unique.map((id) => byPublicId.get(id)).filter((item): item is PublicVideo => Boolean(item));
  }

  /** Any non-deleted library video, including ones still converting. */
  async listByPublicIds(publicIds: string[], max = 12): Promise<PublicVideo[]> {
    const unique = [...new Set(publicIds)].filter(Boolean).slice(0, max);
    if (unique.length === 0) return [];

    const rows = await this.db.instance
      .select()
      .from(videos)
      .where(and(inArray(videos.publicId, unique), isNull(videos.deletedAt)));

    return rows.map((row) => toPublicVideo(row));
  }

  async updateMetadata(publicId: string, data: UpdateVideoMetadataSchemaType, opts: { userId: number; isAdmin: boolean }) {
    const row = await this.requireOwnedOrAdmin(publicId, opts);

    // User-uploaded feed videos stay draft until an admin publishes them.
    const wantsPublishControl =
      data.published !== undefined || data.publishedAt !== undefined;
    if (wantsPublishControl && !opts.isAdmin) {
      throw new AppError("فقط مدیر می‌تواند ویدیو را منتشر یا از انتشار خارج کند.", 403);
    }

    return this.db.instance.transaction(async (tx) => {
      const payload: Partial<VideoRow> = {
        updatedAt: new Date(),
      };

      if (data.title !== undefined) payload.title = data.title;
      if (data.description !== undefined) payload.description = data.description;

      if (data.published === false) {
        payload.publishedAt = null;
      } else if (data.publishedAt !== undefined) {
        // Explicit time (including null) wins; future = scheduled until that moment.
        payload.publishedAt = data.publishedAt;
      } else if (data.published === true) {
        payload.publishedAt = row.publishedAt ?? new Date();
      }

      if (Object.keys(payload).length > 1) {
        await tx.update(videos).set(payload).where(eq(videos.id, row.id));
      }

      if (data.tagIds !== undefined) {
        await tagServiceInstance.replaceVideoTags(tx, row.id, data.tagIds);
      } else if (data.tagSlugs) {
        const tagIds = await tagServiceInstance.ensureTagIds(tx, data.tagSlugs);
        await tagServiceInstance.replaceVideoTags(tx, row.id, tagIds);
      }

      const [updated] = await tx.select().from(videos).where(eq(videos.id, row.id)).limit(1);
      if (!updated) throw new AppError("ویدیو یافت نشد.", 404);

      const tagMap = await tagServiceInstance.getTagsForVideos([updated.id]);
      return toPublicVideo(updated, tagMap.get(updated.id) ?? []);
    });
  }

  /** Admin dashboard: general-channel feed videos only (not ad/product listing videos). */
  async listAll(query: ListVideosQuerySchemaType) {
    const generalChannelId = resolveArvanVodChannelId("general");
    return this.list({
      ...query,
      arvanChannelId: generalChannelId || undefined,
      adminQueueOrder: true,
      includeUploader: true,
    });
  }

  /** Admin review/download: any non-deleted video, including unpublished user uploads. */
  async getAdminDownload(userId: number, publicId: string) {
    const row = await this.requireOwnedOrAdmin(publicId, { userId, isAdmin: true });
    const ready = await this.ensurePlaybackUrls(await this.reconcile(row));
    if (ready.status !== "ready") {
      throw new AppError("ویدیو هنوز آماده دانلود نیست.", 409);
    }

    const sourceUrl = ready.mp4Url?.trim() || "";
    if (!sourceUrl) {
      throw new AppError("فایل دانلود این ویدیو در دسترس نیست.", 404);
    }

    const safeTitle = (ready.title?.trim() || ready.publicId).replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80);
    return {
      sourceUrl,
      filename: `${safeTitle || ready.publicId}.mp4`,
    };
  }

  private async list(
    query: ListVideosQuerySchemaType & {
      userId?: number;
      arvanChannelId?: string;
      feedOnly?: boolean;
      /** Admin: scheduled → drafts → published. */
      adminQueueOrder?: boolean;
      /** Admin: attach uploader phone/name for moderation. */
      includeUploader?: boolean;
    },
  ) {
    const {
      page,
      limit,
      status,
      userId,
      arvanChannelId,
      feedOnly,
      tag,
      tags,
      search,
      publishState,
      adminQueueOrder,
      includeUploader,
    } = query;
    const tagSlugs = tags ?? (tag ? [tag] : undefined);
    const now = new Date();
    const where = and(
      isNull(videos.deletedAt),
      userId ? eq(videos.userId, userId) : undefined,
      status ? eq(videos.status, status) : undefined,
      arvanChannelId ? eq(videos.arvanChannelId, arvanChannelId) : undefined,
      feedOnly
        ? and(eq(videos.entityType, "NONE"), isNotNull(videos.publishedAt), lte(videos.publishedAt, now))
        : undefined,
      publishState === "draft" ? and(eq(videos.entityType, "NONE"), isNull(videos.publishedAt)) : undefined,
      publishState === "scheduled"
        ? and(eq(videos.entityType, "NONE"), isNotNull(videos.publishedAt), gt(videos.publishedAt, now))
        : undefined,
      publishState === "published"
        ? and(eq(videos.entityType, "NONE"), isNotNull(videos.publishedAt), lte(videos.publishedAt, now))
        : undefined,
      tagServiceInstance.videoTagsFilter(tagSlugs),
      persianContainsWhere([videos.title, videos.description], search),
    );

    const orderBy = adminQueueOrder
      ? [
          // 0 = scheduled, 1 = library draft, 2 = live published
          asc(sql`(CASE
            WHEN ${videos.publishedAt} IS NOT NULL AND ${videos.publishedAt} > ${now} THEN 0
            WHEN ${videos.publishedAt} IS NULL THEN 1
            ELSE 2
          END)`),
          asc(sql`(CASE
            WHEN ${videos.publishedAt} IS NOT NULL AND ${videos.publishedAt} > ${now} THEN ${videos.publishedAt}
            ELSE NULL
          END)`),
          desc(sql`(CASE WHEN ${videos.publishedAt} IS NULL THEN ${videos.createdAt} ELSE NULL END)`),
          desc(sql`(CASE
            WHEN ${videos.publishedAt} IS NOT NULL AND ${videos.publishedAt} <= ${now} THEN ${videos.publishedAt}
            ELSE NULL
          END)`),
          desc(videos.id),
        ]
      : feedOnly
        ? [desc(videos.publishedAt), desc(videos.id)]
        : [desc(videos.publishedAt), desc(videos.createdAt), desc(videos.id)];

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(videos)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(videos).where(where),
    ]);

    const tagMap = await tagServiceInstance.getTagsForVideos(rows.map((row) => row.id));

    const uploaderMap = new Map<
      number,
      { id: number; phone: string; firstName: string | null; lastName: string | null }
    >();
    if (includeUploader && rows.length > 0) {
      const uploaderIds = [...new Set(rows.map((row) => row.userId))];
      const uploaderRows = await this.db.instance
        .select({
          id: users.id,
          phone: users.phone,
          firstName: users.firstName,
          lastName: users.lastName,
        })
        .from(users)
        .where(inArray(users.id, uploaderIds));
      for (const uploader of uploaderRows) {
        uploaderMap.set(uploader.id, uploader);
      }
    }

    return {
      data: rows.map((row) => ({
        ...toPublicVideo(row, tagMap.get(row.id) ?? []),
        entityType: row.entityType,
        entityId: row.entityId,
        createdAt: row.createdAt,
        ...(includeUploader
          ? {
              userId: row.userId,
              uploader: uploaderMap.get(row.userId) ?? null,
            }
          : {}),
      })),
      pagination: buildPagePagination(page, limit, total),
    };
  }

  private async incrementViewCount(id: number) {
    await this.db.instance
      .update(videos)
      .set({ viewCount: sql`${videos.viewCount} + 1` })
      .where(eq(videos.id, id));
  }

  private async requireOwnedOrAdmin(publicId: string, opts: { userId: number; isAdmin: boolean }) {
    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(and(eq(videos.publicId, publicId), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("ویدیو یافت نشد.", 404);
    if (!opts.isAdmin && row.userId !== opts.userId) throw new AppError("ویدیو یافت نشد.", 404);

    return row;
  }

  async remove(publicId: string, opts: { userId: number; isAdmin: boolean }) {
    const row = await this.requireDeletable(publicId, opts);
    await this.deleteRow(row);
    return { publicId };
  }

  /**
   * Sweeps up "orphan" videos: uploaded through a create form but never linked
   * to a listing (entity_type = NONE) and older than `olderThanMinutes`. This is
   * the reliable backstop for users who abandon the form or navigate away — the
   * browser can't be trusted to clean up on unload. Deletes them from Arvan too.
   */
  async cleanupOrphans(olderThanMinutes = 120) {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);

    let rows: VideoRow[] = [];
    try {
      rows = await this.db.instance
        .select()
        .from(videos)
        .where(and(eq(videos.entityType, "NONE"), isNull(videos.deletedAt), lt(videos.createdAt, cutoff)))
        .limit(200);
    } catch {
      return { deleted: 0 };
    }

    let deleted = 0;
    for (const row of rows) {
      try {
        await this.deleteRow(row);
        deleted += 1;
      } catch {
        // leave for the next sweep
      }
    }
    return { deleted };
  }

  /**
   * Best-effort cleanup of any video attached to a listing when the listing is
   * deleted. Never throws so it cannot block listing removal.
   */
  async deleteByEntity(entityType: Exclude<VideoEntityType, "NONE">, entityId: number) {
    try {
      const rows = await this.db.instance
        .select()
        .from(videos)
        .where(and(eq(videos.entityType, entityType), eq(videos.entityId, entityId), isNull(videos.deletedAt)));

      for (const row of rows) {
        try {
          await this.deleteRow(row);
        } catch {
          // ignore per-video failures; dashboard/bulk-delete can retry later
        }
      }
    } catch {
      // ignore — listing deletion must not fail because of video cleanup
    }
  }

  async bulkRemove(publicIds: string[], opts: { userId: number; isAdmin: boolean }) {
    const where = and(
      inArray(videos.publicId, publicIds),
      isNull(videos.deletedAt),
      opts.isAdmin ? undefined : eq(videos.userId, opts.userId),
    );

    const rows = await this.db.instance.select().from(videos).where(where);

    const deleted: string[] = [];
    const failed: string[] = [];
    for (const row of rows) {
      try {
        await this.deleteRow(row);
        deleted.push(row.publicId);
      } catch {
        failed.push(row.publicId);
      }
    }

    return { deleted, failed };
  }

  private async deleteRow(row: VideoRow) {
    // Remove from Arvan first so a failure surfaces (and the caller can retry)
    // instead of leaving an orphaned video in the cloud.
    if (row.arvanVideoId) {
      await this.arvan.deleteVideo(row.arvanVideoId);
    } else if (row.arvanUploadUrl) {
      // Abandoned upload (file uploaded but never converted) — clean up the file.
      await this.arvan.deleteUploadFile(row.arvanUploadUrl);
    }

    await this.db.instance.update(videos).set({ deletedAt: new Date(), updatedAt: new Date() }).where(eq(videos.id, row.id));
  }

  // ─── Guards ─────────────────────────────────────────────────────────────────

  private async assertUploadComplete(row: VideoRow) {
    if (!row.arvanUploadUrl) return;

    const { offset, length } = await this.arvan.headUpload(row.arvanUploadUrl);
    const expected = length ?? row.sizeBytes ?? null;

    if (expected != null && offset < expected) {
      throw new AppError(
        `آپلود ویدیو هنوز کامل نشده است (${offset.toLocaleString("fa-IR")} از ${expected.toLocaleString("fa-IR")} بایت).`,
        400,
      );
    }
  }

  private async requireOwned(userId: number, publicId: string): Promise<VideoRow> {
    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(and(eq(videos.publicId, publicId), eq(videos.userId, userId), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("ویدیو یافت نشد.", 404);
    return row;
  }

  private async requireDeletable(publicId: string, opts: { userId: number; isAdmin: boolean }): Promise<VideoRow> {
    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(and(eq(videos.publicId, publicId), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("ویدیو یافت نشد.", 404);
    if (!opts.isAdmin && row.userId !== opts.userId) {
      throw new AppError("اجازه حذف این ویدیو را ندارید.", 403);
    }
    return row;
  }
}

export const videoServiceInstance = new VideoService(dbServiceInstance, arvanVodClient, webSocketGatewayInstance);
