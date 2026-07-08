import { randomUUID } from "crypto";

import { and, count, desc, eq, inArray, isNull, lt } from "drizzle-orm";

import { videos } from "@/config";
import { AppError } from "@/core";
import { DBService, dbServiceInstance } from "@/core";
import { buildPagePagination } from "@/common/dto/pagination-query.dto";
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
import {
  DEFAULT_SINGLE_CONVERT_PROFILE,
  pickSingleConvertProfile,
} from "@modules/video/video-transcode.utils";

type VideoRow = typeof videos.$inferSelect;
type VideoEntityType = VideoRow["entityType"];

/** Poll cadence + ceiling while a video transcodes (self-healing status endpoint is the backstop). */
const POLL_INTERVAL_MS = 5_000;
const POLL_MAX_ATTEMPTS = 240; // ~20 minutes

export type PublicVideo = {
  publicId: string;
  title: string | null;
  status: VideoRow["status"];
  playerUrl: string | null;
  hlsUrl: string | null;
  thumbnailUrl: string | null;
  durationSec: number | null;
};

const toPublicVideo = (row: VideoRow): PublicVideo => ({
  publicId: row.publicId,
  title: row.title,
  status: row.status,
  playerUrl: row.playerUrl,
  hlsUrl: row.hlsUrl,
  thumbnailUrl: row.thumbnailUrl,
  durationSec: row.durationSec,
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

  async initUpload(userId: number, data: InitVideoUploadSchemaType) {
    if (data.channel === "general") {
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
      status: "uploading",
      uploadToken,
      arvanChannelId: channelId,
      arvanFileId: session.fileId,
      arvanUploadUrl: session.uploadUrl,
      sizeBytes: data.size,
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

  async finalizeUpload(userId: number, publicId: string, opts?: FinalizeVideoUploadSchemaType) {
    const row = await this.requireOwned(userId, publicId);

    if (!row.arvanFileId) throw new AppError("فایل ویدیو یافت نشد.", 400);
    if (row.status === "ready" || row.status === "converting") return toPublicVideo(row);

    const convertInfo =
      opts?.width && opts?.height
        ? pickSingleConvertProfile(opts.width, opts.height)
        : DEFAULT_SINGLE_CONVERT_PROFILE;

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

  async getStatus(userId: number, publicId: string): Promise<PublicVideo> {
    const row = await this.requireOwned(userId, publicId);
    const reconciled = await this.reconcile(row);
    return toPublicVideo(reconciled);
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
    if (row.status !== "converting" || !row.arvanVideoId) return row;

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
            thumbnailUrl: state.thumbnailUrl,
            durationSec: state.durationSec,
            updatedAt: new Date(),
          }
        : { status: "failed", updatedAt: new Date() };

    await this.db.instance.update(videos).set(patch).where(eq(videos.id, row.id));

    const next = { ...row, ...patch } as VideoRow;
    this.notify(next);
    return next;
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
   * Attaches a user's uploaded video to a listing during creation. Safe no-op
   * when `publicId` is empty. Runs inside the caller's transaction.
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
      .where(and(eq(videos.publicId, publicId), eq(videos.userId, userId), isNull(videos.deletedAt)))
      .limit(1);

    if (!row) throw new AppError("ویدیوی انتخاب‌شده یافت نشد.", 404);
    if (row.entityType !== "NONE" && row.entityId) {
      throw new AppError("این ویدیو قبلاً به یک آگهی متصل شده است.", 409);
    }

    await tx
      .update(videos)
      .set({ entityType, entityId, updatedAt: new Date() })
      .where(eq(videos.id, row.id));
  }

  /** Public playback lookup for a listing's ready video (null while converting/absent). */
  async getForEntity(entityType: Exclude<VideoEntityType, "NONE">, entityId: number): Promise<PublicVideo | null> {
    const [row] = await this.db.instance
      .select()
      .from(videos)
      .where(
        and(
          eq(videos.entityType, entityType),
          eq(videos.entityId, entityId),
          isNull(videos.deletedAt),
        ),
      )
      .orderBy(desc(videos.id))
      .limit(1);

    if (!row) return null;
    const reconciled = await this.reconcile(row);
    return toPublicVideo(reconciled);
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
    });
  }

  /** Admin-wide listing for the future management dashboard. */
  async listAll(query: ListVideosQuerySchemaType) {
    return this.list(query);
  }

  private async list(
    query: ListVideosQuerySchemaType & { userId?: number; arvanChannelId?: string },
  ) {
    const { page, limit, status, userId, arvanChannelId } = query;
    const where = and(
      isNull(videos.deletedAt),
      userId ? eq(videos.userId, userId) : undefined,
      status ? eq(videos.status, status) : undefined,
      arvanChannelId ? eq(videos.arvanChannelId, arvanChannelId) : undefined,
    );

    const [rows, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(videos)
        .where(where)
        .orderBy(desc(videos.createdAt), desc(videos.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(videos).where(where),
    ]);

    return {
      data: rows.map((row) => ({
        ...toPublicVideo(row),
        entityType: row.entityType,
        entityId: row.entityId,
        createdAt: row.createdAt,
      })),
      pagination: buildPagePagination(page, limit, total),
    };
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
        .where(
          and(eq(videos.entityType, "NONE"), isNull(videos.deletedAt), lt(videos.createdAt, cutoff)),
        )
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
        .where(
          and(eq(videos.entityType, entityType), eq(videos.entityId, entityId), isNull(videos.deletedAt)),
        );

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

    await this.db.instance
      .update(videos)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(videos.id, row.id));
  }

  // ─── Guards ─────────────────────────────────────────────────────────────────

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

export const videoServiceInstance = new VideoService(
  dbServiceInstance,
  arvanVodClient,
  webSocketGatewayInstance,
);
