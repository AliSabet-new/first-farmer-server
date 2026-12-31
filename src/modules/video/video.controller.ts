import { ApiResponse, AppError, catchAsync } from "@/core";

import { VideoService, videoServiceInstance } from "@modules/video/video.service";
import type {
  BulkDeleteVideosSchemaType,
  FinalizeVideoUploadSchemaType,
  InitVideoUploadSchemaType,
  ListVideosQuerySchemaType,
  UpdateVideoMetadataSchemaType,
} from "@modules/video/video.dto";

const TUS_VERSION = "1.0.0";
const isAdminRole = (role?: string) => role === "ADMIN" || role === "SUPER_ADMIN";

export class VideoController {
  constructor(private readonly service: VideoService) {}

  initUpload = catchAsync<InitVideoUploadSchemaType>(async (req, res) => {
    const data = await this.service.initUpload(req.userId!, req.body);
    res.json(ApiResponse.success(data, "جلسه آپلود ویدیو ایجاد شد"));
  });

  adminInitUpload = catchAsync<InitVideoUploadSchemaType>(async (req, res) => {
    const data = await this.service.initUpload(req.userId!, { ...req.body, channel: "general" }, { isAdmin: true });
    res.json(ApiResponse.success(data, "جلسه آپلود ویدیو ایجاد شد"));
  });

  adminFinalizeUpload = catchAsync<FinalizeVideoUploadSchemaType>(async (req, res) => {
    const data = await this.service.finalizeUpload(req.userId!, req.params.publicId, req.body, {
      isAdmin: isAdminRole(req.role),
    });
    res.json(ApiResponse.success(data, "ویدیو در حال پردازش است"));
  });

  adminGetStatus = catchAsync(async (req, res) => {
    const data = await this.service.getStatus(req.userId!, req.params.publicId, {
      isAdmin: isAdminRole(req.role),
    });
    res.json(ApiResponse.success(data));
  });

  adminUpdateMetadata = catchAsync(async (req, res) => {
    const data = await this.service.updateMetadata(req.params.publicId, req.body as UpdateVideoMetadataSchemaType, {
      userId: req.userId!,
      isAdmin: isAdminRole(req.role),
    });
    res.json(ApiResponse.success(data, "ویدیو به‌روزرسانی شد"));
  });

  finalizeUpload = catchAsync<FinalizeVideoUploadSchemaType>(async (req, res) => {
    const data = await this.service.finalizeUpload(req.userId!, req.params.publicId, req.body);
    res.json(ApiResponse.success(data, "ویدیو در حال پردازش است"));
  });

  getStatus = catchAsync(async (req, res) => {
    const data = await this.service.getStatus(req.userId!, req.params.publicId);
    res.json(ApiResponse.success(data));
  });

  // Public Arvan VOD webhook (no auth): Arvan notifies us when conversion changes.
  webhook = catchAsync(async (req, res) => {
    await this.service.handleWebhook((req.body ?? {}) as Record<string, unknown>);
    res.json(ApiResponse.success(null, "ok"));
  });

  listFeed = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as ListVideosQuerySchemaType | undefined) ?? { page: 0, limit: 20 };
    const result = await this.service.listFeed(query);
    res.json(ApiResponse.success(result));
  });

  getFeedVideo = catchAsync(async (req, res) => {
    const data = await this.service.getFeedByPublicId(req.params.publicId);
    res.json(ApiResponse.success(data));
  });

  getEmbedVideo = catchAsync(async (req, res) => {
    const data = await this.service.getEmbedByPublicId(req.params.publicId);
    res.json(ApiResponse.success(data));
  });

  listEmbedVideos = catchAsync(async (req, res) => {
    const query = req.validatedQuery as { ids: string[] };
    const data = await this.service.getEmbedByPublicIds(query.ids);
    res.json(ApiResponse.success(data));
  });

  listMine = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as ListVideosQuerySchemaType | undefined) ?? { page: 0, limit: 20 };
    const result = await this.service.listMine(req.userId!, query);
    res.json(ApiResponse.success(result));
  });

  listAll = catchAsync(async (req, res) => {
    const query = (req.validatedQuery as ListVideosQuerySchemaType | undefined) ?? { page: 0, limit: 20 };
    const result = await this.service.listAll(query);
    res.json(ApiResponse.success(result));
  });

  adminDownload = catchAsync(async (req, res) => {
    const payload = await this.service.getAdminDownload(req.userId!, req.params.publicId);
    if (!/^https?:\/\//i.test(payload.sourceUrl)) {
      throw new AppError("فایل دانلود این ویدیو در دسترس نیست.", 404);
    }

    let upstream: Response;
    try {
      upstream = await fetch(payload.sourceUrl, {
        redirect: "follow",
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      throw new AppError("دانلود ویدیو ناموفق بود.", 502);
    }

    if (!upstream.ok) {
      throw new AppError("دانلود ویدیو ناموفق بود.", 502);
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    const asciiName = payload.filename.replace(/[^\x20-\x7E]/g, "_").replace(/"/g, "");
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "video/mp4");
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(payload.filename)}`,
    );
    res.setHeader("Cache-Control", "no-store");
    res.send(buffer);
  });

  remove = catchAsync(async (req, res) => {
    const data = await this.service.remove(req.params.publicId, {
      userId: req.userId!,
      isAdmin: isAdminRole(req.role),
    });
    res.json(ApiResponse.success(data, "ویدیو حذف شد"));
  });

  bulkRemove = catchAsync(async (req, res) => {
    const body = req.body as BulkDeleteVideosSchemaType;
    const data = await this.service.bulkRemove(body.publicIds, {
      userId: req.userId!,
      isAdmin: isAdminRole(req.role),
    });
    res.json(ApiResponse.success(data, "ویدیوهای انتخاب‌شده حذف شدند"));
  });

  // ─── TUS resumable-upload streaming proxy (token-authorized) ─────────────────

  headChunk = catchAsync(async (req, res) => {
    const { uploadUrl } = await this.service.resolveUploadTarget(req.params.token);
    const { offset, length } = await this.service.proxyHead(uploadUrl);

    res.setHeader("Tus-Resumable", TUS_VERSION);
    res.setHeader("Upload-Offset", String(offset));
    if (length != null) res.setHeader("Upload-Length", String(length));
    res.setHeader("Cache-Control", "no-store");
    res.status(200).end();
  });

  patchChunk = catchAsync(async (req, res) => {
    const { uploadUrl } = await this.service.resolveUploadTarget(req.params.token);
    const offset = Number(req.header("upload-offset") ?? "0");
    const chunk = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

    if (!Number.isFinite(offset) || offset < 0) {
      throw new AppError("آفست آپلود نامعتبر است.", 400);
    }
    if (chunk.length === 0) {
      throw new AppError("بدنه درخواست آپلود خالی است.", 400);
    }

    const result = await this.service.proxyPatch(uploadUrl, offset, chunk);

    res.setHeader("Tus-Resumable", TUS_VERSION);
    res.setHeader("Upload-Offset", String(result.offset));
    res.status(204).end();
  });
}

export const videoControllerInstance = new VideoController(videoServiceInstance);
