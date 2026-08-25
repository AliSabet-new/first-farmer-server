import { z } from "zod";

import { VIDEO_UPLOAD_CHANNELS } from "@modules/video/video.constants";

/** 80 MB hard cap for a single video upload session. */
const MAX_VIDEO_BYTES = 80 * 1024 * 1024;

const VIDEO_MIME_PREFIX = "video/";

export const InitVideoUploadSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  filetype: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((value) => value.startsWith(VIDEO_MIME_PREFIX), "فقط فایل ویدیویی مجاز است."),
  size: z.coerce.number().int().positive().max(MAX_VIDEO_BYTES),
  title: z.string().trim().max(255).optional(),
  /** Arvan VOD channel bucket: general, classified ads, or owner products. */
  channel: z.enum(VIDEO_UPLOAD_CHANNELS).default("general"),
});
export type InitVideoUploadSchemaType = z.infer<typeof InitVideoUploadSchema>;

export const VideoPublicIdParamSchema = z.object({
  publicId: z.string().trim().uuid(),
});
export type VideoPublicIdParamSchemaType = z.infer<typeof VideoPublicIdParamSchema>;

/** Bulk embed lookup: comma-separated UUIDs, max 20. */
export const VideoEmbedIdsQuerySchema = z.object({
  ids: z
    .string()
    .trim()
    .min(1)
    .transform((value, ctx) => {
      const raw = [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
      if (raw.length === 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "حداقل یک شناسه ویدیو لازم است." });
        return z.NEVER;
      }
      if (raw.length > 20) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "حداکثر ۲۰ ویدیو در هر درخواست." });
        return z.NEVER;
      }
      const uuids: string[] = [];
      for (const id of raw) {
        const parsed = z.string().uuid().safeParse(id);
        if (!parsed.success) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: `شناسه نامعتبر: ${id}` });
          return z.NEVER;
        }
        uuids.push(parsed.data);
      }
      return uuids;
    }),
});
export type VideoEmbedIdsQuerySchemaType = z.infer<typeof VideoEmbedIdsQuerySchema>;

export const BulkDeleteVideosSchema = z.object({
  publicIds: z.array(z.string().trim().uuid()).min(1).max(100),
});
export type BulkDeleteVideosSchemaType = z.infer<typeof BulkDeleteVideosSchema>;

export const ListVideosQuerySchema = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(["pending_upload", "uploading", "converting", "ready", "failed"]).optional(),
  /**
   * Admin: filter feed videos by publish state.
   * - draft: no publishedAt
   * - scheduled: publishedAt in the future (auto-goes live then)
   * - published: publishedAt set and <= now (on /videos)
   */
  publishState: z.enum(["draft", "scheduled", "published"]).optional(),
  /** Single tag slug (legacy). Prefer `tags` for multi-select. */
  tag: z.string().trim().min(1).max(255).optional(),
  /** Comma-separated tag slugs, e.g. tags=amoozesh,kesht */
  tags: z
    .string()
    .trim()
    .optional()
    .transform((value) => {
      if (!value) return undefined;
      const slugs = [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))].slice(0, 10);
      return slugs.length ? slugs : undefined;
    }),
  search: z.string().trim().min(1).max(100).optional(),
});
export type ListVideosQuerySchemaType = z.infer<typeof ListVideosQuerySchema>;

const optionalNullableDate = z.preprocess((value) => {
  if (value === undefined) return undefined;
  if (value === null || value === "" || value === "null") return null;
  return value;
}, z.coerce.date().optional().nullable());

export const UpdateVideoMetadataSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
  tagIds: z.array(z.coerce.number().int().positive()).max(20).optional(),
  tagSlugs: z.array(z.string().trim().min(1).max(255)).max(20).optional(),
  /** true = publish (now or at publishedAt), false = unpublish to library. */
  published: z.boolean().optional(),
  /**
   * Go-live time. Future = scheduled (hidden from /videos until then).
   * Omit with published:true and empty/null → publish immediately.
   */
  publishedAt: optionalNullableDate,
});
export type UpdateVideoMetadataSchemaType = z.infer<typeof UpdateVideoMetadataSchema>;

/** Source dimensions sent by the client after reading file metadata (for single-quality transcode). */
export const FinalizeVideoUploadSchema = z.object({
  width: z.coerce.number().int().positive().max(7680).optional(),
  height: z.coerce.number().int().positive().max(4320).optional(),
});
export type FinalizeVideoUploadSchemaType = z.infer<typeof FinalizeVideoUploadSchema>;
