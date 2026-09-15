import { ARVAN_VOD_AUTH_HEADER, ARVAN_VOD_BASE_URL } from "@/common/constants";
import { AppError } from "@/core";

import type { ArvanConvertInfo } from "@modules/video/video-transcode.utils";

/**
 * Thin, dependency-free client for the ArvanCloud VOD 2.0 API.
 *
 * Responsibilities are limited to the calls we orchestrate server-side:
 *  - creating a resumable (TUS) upload session,
 *  - forwarding a single upload chunk (HEAD/PATCH) for the streaming proxy,
 *  - registering the uploaded file as a video (kicks off transcoding),
 *  - polling a video's conversion state,
 *  - deleting a video (single + used by bulk delete).
 *
 * The API key never leaves the server: every request injects the
 * `Authorization: Apikey <key>` header here.
 */

const TUS_VERSION = "1.0.0";

export type ArvanTusSession = {
  fileId: string;
  uploadUrl: string;
};

export type ArvanVideoState = {
  id: string;
  status: "converting" | "ready" | "failed";
  playerUrl: string | null;
  hlsUrl: string | null;
  mp4Url: string | null;
  thumbnailUrl: string | null;
  durationSec: number | null;
};

const ensureConfigured = (channelId?: string) => {
  if (!ARVAN_VOD_AUTH_HEADER) {
    throw new AppError("سرویس ویدیو پیکربندی نشده است.", 503);
  }
  if (channelId !== undefined && !channelId) {
    throw new AppError("کانال ویدیو پیکربندی نشده است.", 503);
  }
};

const authHeaders = (extra: Record<string, string> = {}): Record<string, string> => ({
  Authorization: ARVAN_VOD_AUTH_HEADER,
  ...extra,
});

const base64 = (value: string) => Buffer.from(value, "utf8").toString("base64");

const REQUEST_TIMEOUT_MS = 20_000;
const PATCH_UPLOAD_TIMEOUT_MS = 120_000;
const MAX_ATTEMPTS = 6;
/** Exponential-ish backoff (ms) between attempts to ride out flaky ISP → Arvan links. */
const RETRY_BACKOFF_MS = [500, 1_000, 2_000, 3_000, 5_000];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const parseArvanErrorMessage = (body: unknown): string => {
  if (!body || typeof body !== "object") return "";
  const record = body as Record<string, unknown>;
  if (typeof record.message === "string" && record.message.trim()) return record.message.trim();
  const errors = record.errors;
  if (errors && typeof errors === "object") {
    const parts = Object.values(errors as Record<string, unknown>)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
    if (parts.length > 0) return parts.join(" ");
  }
  return "";
};

const mapArvanCreateVideoError = (
  status: number,
  body: unknown,
  meta?: { requestId?: string | null; rawBody?: string; url?: string },
): AppError => {
  const detail = parseArvanErrorMessage(body);
  const upstream = {
    status,
    url: meta?.url,
    requestId: meta?.requestId ?? undefined,
    body: body ?? (meta?.rawBody ? meta.rawBody : undefined),
  };

  if (status === 403) {
    const technical =
      detail ||
      `HTTP ${status}${meta?.requestId ? `, x-request-id: ${meta.requestId}` : ""}, body: ${JSON.stringify(body ?? meta?.rawBody ?? null)}`;
    return new AppError(
      `کلید API آروان اجازه ساخت ویدیو ندارد (POST /videos → ${status}). ${technical}`,
      403,
      { upstream },
    );
  }
  if (status === 401) {
    const technical =
      detail ||
      `HTTP ${status}${meta?.requestId ? `, x-request-id: ${meta.requestId}` : ""}, body: ${JSON.stringify(body ?? meta?.rawBody ?? null)}`;
    return new AppError(`کلید API سرویس ویدیو آروان معتبر نیست. ${technical}`, 401, { upstream });
  }
  const suffix =
    detail ||
    `HTTP ${status}${meta?.requestId ? `, x-request-id: ${meta.requestId}` : ""}, body: ${JSON.stringify(body ?? meta?.rawBody ?? null)}`;
  return new AppError(`ثبت ویدیو ناموفق بود. ${suffix}`.trim(), status >= 400 && status < 600 ? status : 502, {
    upstream,
  });
};

/**
 * fetch wrapper with a hard timeout and retries for transient network failures
 * (e.g. flaky ISP → Arvan connectivity: ConnectionRefused / timeouts / 5xx).
 * Never retries once bytes are being uploaded — used only for control-plane calls.
 */
async function fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        ...init,
        signal: controller.signal,
        // Avoid reusing a possibly-dead pooled socket (a common cause of the
        // intermittent ConnectionRefused on flaky links).
        keepalive: false,
      });
      clearTimeout(timer);

      // Retry only on transient upstream errors.
      if ((res.status >= 500 || res.status === 429) && attempt < MAX_ATTEMPTS - 1) {
        await sleep(RETRY_BACKOFF_MS[attempt] ?? 5_000);
        continue;
      }
      return res;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      if (attempt < MAX_ATTEMPTS - 1) {
        await sleep(RETRY_BACKOFF_MS[attempt] ?? 5_000);
        continue;
      }
    }
  }

  throw new AppError(
    "ارتباط با سرویس ویدیو برقرار نشد. لطفاً چند لحظه بعد دوباره تلاش کنید.",
    503,
    lastError instanceof Error ? { cause: lastError.message } : undefined,
  );
}

const toAbsoluteUploadUrl = (location: string): string => {
  if (/^https?:\/\//i.test(location)) return location;
  // Some responses return a path-only Location; resolve against the API host.
  const host = new URL(ARVAN_VOD_BASE_URL).origin;
  return `${host}${location.startsWith("/") ? "" : "/"}${location}`;
};

export class ArvanVodClient {
  /** Creates a TUS upload session and returns the resumable upload URL + file id. */
  async createUploadSession(params: {
    channelId: string;
    filename: string;
    filetype: string;
    size: number;
  }): Promise<ArvanTusSession> {
    ensureConfigured(params.channelId);

    const metadata = [`filename ${base64(params.filename)}`, `filetype ${base64(params.filetype)}`].join(",");

    const res = await fetchWithRetry(`${ARVAN_VOD_BASE_URL}/channels/${params.channelId}/files`, {
      method: "POST",
      headers: authHeaders({
        "Tus-Resumable": TUS_VERSION,
        "Upload-Length": String(params.size),
        "Upload-Metadata": metadata,
      }),
    });

    if (res.status !== 201) {
      const detail = await res.text().catch(() => "");
      throw new AppError(`ایجاد جلسه آپلود ویدیو ناموفق بود. (${res.status}) ${detail}`.trim(), 502);
    }

    const location = res.headers.get("location") || res.headers.get("Location");
    if (!location) throw new AppError("پاسخ سرویس ویدیو فاقد آدرس آپلود بود.", 502);

    const uploadUrl = toAbsoluteUploadUrl(location);
    const fileId = uploadUrl.split("?")[0].replace(/\/$/, "").split("/").pop() || "";
    if (!fileId) throw new AppError("شناسه فایل ویدیو دریافت نشد.", 502);

    return { fileId, uploadUrl };
  }

  /** Proxies a TUS HEAD to read the current upload offset from Arvan. */
  async headUpload(uploadUrl: string): Promise<{ offset: number; length: number | null }> {
    ensureConfigured();

    const res = await fetchWithRetry(uploadUrl, {
      method: "HEAD",
      headers: authHeaders({ "Tus-Resumable": TUS_VERSION }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new AppError(`دریافت وضعیت آپلود ناموفق بود. (${res.status}) ${detail}`.trim(), 502);
    }

    const offset = Number(res.headers.get("upload-offset") ?? "0");
    const lengthHeader = res.headers.get("upload-length");
    return {
      offset: Number.isFinite(offset) ? offset : 0,
      length: lengthHeader ? Number(lengthHeader) : null,
    };
  }

  /** Proxies a single TUS PATCH chunk to Arvan and returns the new offset. */
  async patchUpload(params: { uploadUrl: string; offset: number; chunk: Buffer }): Promise<{ offset: number }> {
    ensureConfigured();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PATCH_UPLOAD_TIMEOUT_MS);

    try {
      const res = await fetch(params.uploadUrl, {
        method: "PATCH",
        headers: authHeaders({
          "Tus-Resumable": TUS_VERSION,
          "Upload-Offset": String(params.offset),
          "Content-Type": "application/offset+octet-stream",
        }),
        body: params.chunk as unknown as BodyInit,
        signal: controller.signal,
        keepalive: false,
      });

      if (res.status !== 204 && res.status !== 200) {
        const detail = await res.text().catch(() => "");
        throw new AppError(`آپلود بخش ویدیو ناموفق بود. (${res.status}) ${detail}`.trim(), 502);
      }

      const nextOffset = Number(res.headers.get("upload-offset") ?? String(params.offset + params.chunk.length));
      return { offset: Number.isFinite(nextOffset) ? nextOffset : params.offset + params.chunk.length };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        "آپلود بخش ویدیو ناموفق بود. لطفاً اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.",
        503,
        error instanceof Error ? { cause: error.message } : undefined,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  /** Registers the uploaded file as a video and starts transcoding. */
  async createVideo(params: {
    channelId: string;
    fileId: string;
    title: string;
    convertInfo: ArvanConvertInfo;
  }): Promise<{ videoId: string }> {
    ensureConfigured(params.channelId);

    const autoPayload = {
      title: params.title,
      file_id: params.fileId,
      convert_mode: "auto" as const,
      parallel_convert: false,
    };

    const manualPayload = {
      title: params.title,
      file_id: params.fileId,
      convert_mode: "manual" as const,
      convert_info: [params.convertInfo],
      parallel_convert: false,
    };

    try {
      return await this.postCreateVideo(params.channelId, autoPayload);
    } catch (error) {
      if (!(error instanceof AppError) || error.statusCode === 403 || error.statusCode === 401) {
        throw error;
      }
      return this.postCreateVideo(params.channelId, manualPayload);
    }
  }

  private async postCreateVideo(
    channelId: string,
    payload: Record<string, unknown>,
  ): Promise<{ videoId: string }> {
    const url = `${ARVAN_VOD_BASE_URL}/channels/${channelId}/videos`;
    const res = await fetchWithRetry(url, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json", Accept: "application/json" }),
      body: JSON.stringify(payload),
    });

    const rawBody = await res.text().catch(() => "");
    let body: { data?: { id?: string } } | string | null = null;
    try {
      body = rawBody ? (JSON.parse(rawBody) as { data?: { id?: string } }) : null;
    } catch {
      body = rawBody;
    }

    const parsed = typeof body === "object" && body !== null ? body : null;
    if (!res.ok || !parsed?.data?.id) {
      throw mapArvanCreateVideoError(res.status, body, {
        requestId: res.headers.get("x-request-id"),
        rawBody,
        url,
      });
    }

    return { videoId: parsed.data.id };
  }

  /** Reads a video's current conversion state (used for status polling / self-healing). */
  async getVideo(videoId: string): Promise<ArvanVideoState> {
    ensureConfigured();

    const res = await fetchWithRetry(`${ARVAN_VOD_BASE_URL}/videos/${videoId}`, {
      method: "GET",
      headers: authHeaders({ Accept: "application/json" }),
    });

    const body = (await res.json().catch(() => null)) as { data?: Record<string, unknown> } | null;
    if (!res.ok || !body?.data) {
      throw new AppError(`دریافت اطلاعات ویدیو ناموفق بود. (${res.status})`, 502);
    }

    return normalizeVideoState(videoId, body.data);
  }

  /** Deletes a video on Arvan. Treats 404 as success (already gone). */
  async deleteVideo(videoId: string): Promise<void> {
    ensureConfigured();

    const res = await fetchWithRetry(`${ARVAN_VOD_BASE_URL}/videos/${videoId}`, {
      method: "DELETE",
      headers: authHeaders({ Accept: "application/json" }),
    });

    if (!res.ok && res.status !== 404) {
      const detail = await res.text().catch(() => "");
      throw new AppError(`حذف ویدیو در سرویس ابری ناموفق بود. (${res.status}) ${detail}`.trim(), 502);
    }
  }

  /**
   * Deletes an uploaded TUS file that was never turned into a video (abandoned
   * upload) via a TUS DELETE on the upload URL. Best-effort: 404/410 are treated
   * as success. Never throws so it can't block local cleanup.
   */
  async deleteUploadFile(uploadUrl: string): Promise<void> {
    if (!ARVAN_VOD_AUTH_HEADER) return;

    try {
      await fetchWithRetry(uploadUrl, {
        method: "DELETE",
        headers: authHeaders({ "Tus-Resumable": TUS_VERSION }),
      });
    } catch {
      // best-effort — the file will otherwise be cleaned up by Arvan retention
    }
  }
}

const asString = (value: unknown): string | null => {
  if (typeof value !== "string" || !value.trim()) return null;
  const trimmed = value.trim();
  // Arvan sometimes returns protocol-relative CDN URLs.
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  return trimmed;
};

const asNumber = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

const pickMp4Url = (data: Record<string, unknown>): string | null => {
  const mp4Videos = data.mp4_videos;
  if (!Array.isArray(mp4Videos) || mp4Videos.length === 0) return null;

  const last = mp4Videos[mp4Videos.length - 1];
  if (typeof last === "string") return asString(last);
  if (last && typeof last === "object") {
    const record = last as Record<string, unknown>;
    return (
      asString(record.url) ??
      asString(record.file_url) ??
      asString(record.link) ??
      asString(record.mp4) ??
      null
    );
  }

  return null;
};

/**
 * Maps Arvan's video payload (shape confirmed against the live VOD 2.0 API)
 * into our normalized state.
 *
 * Relevant fields: `status` ("complete"/"failed"/…), `play_ready`, `available`,
 * `hls_playlist`, `player_url`, `thumbnail_url`, `mp4_videos`, and nested
 * `file_info.general.duration`.
 */
function normalizeVideoState(videoId: string, data: Record<string, unknown>): ArvanVideoState {
  const playerUrl = asString(data.player_url);
  const hlsUrl = asString(data.hls_playlist) ?? asString(data.hls_url);
  const mp4Url = pickMp4Url(data);
  const thumbnailUrl = asString(data.thumbnail_url) ?? asString(data.thumbnail);

  const fileInfo = (data.file_info ?? {}) as { general?: { duration?: unknown } };
  const durationSec = asNumber(fileInfo.general?.duration) ?? asNumber(data.duration);

  const rawStatus = String(data.status ?? "").toLowerCase();
  const playReady = Number(data.play_ready) === 1 || Number(data.available) === 1;
  const hasPlayback = Boolean(hlsUrl || mp4Url || playerUrl);

  let status: ArvanVideoState["status"] = "converting";
  if (rawStatus === "failed" || rawStatus === "error") {
    status = "failed";
  } else if (rawStatus === "complete" || rawStatus === "completed" || playReady || hasPlayback) {
    status = "ready";
  }

  return {
    id: videoId,
    status,
    playerUrl,
    hlsUrl,
    mp4Url,
    thumbnailUrl,
    durationSec,
  };
}

export const arvanVodClient = new ArvanVodClient();
