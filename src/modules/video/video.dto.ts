import { z } from "zod";

import { VIDEO_UPLOAD_CHANNELS } from "@modules/video/video.constants";

/** 20 MB hard cap for a single video upload session. */
const MAX_VIDEO_BYTES = 20 * 1024 * 1024;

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
  /** Arvan VOD channel bucket: general feed, classified ads, or owner products. */
  channel: z.enum(VIDEO_UPLOAD_CHANNELS).default("general"),
});
export type InitVideoUploadSchemaType = z.infer<typeof InitVideoUploadSchema>;

export const VideoPublicIdParamSchema = z.object({
  publicId: z.string().trim().uuid(),
});
export type VideoPublicIdParamSchemaType = z.infer<typeof VideoPublicIdParamSchema>;

export const BulkDeleteVideosSchema = z.object({
  publicIds: z.array(z.string().trim().uuid()).min(1).max(100),
});
export type BulkDeleteVideosSchemaType = z.infer<typeof BulkDeleteVideosSchema>;

export const ListVideosQuerySchema = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(["pending_upload", "uploading", "converting", "ready", "failed"]).optional(),
  /** Admin: filter feed videos by publish state (draft = not on /videos yet). */
  publishState: z.enum(["draft", "published"]).optional(),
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

export const UpdateVideoMetadataSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
  tagIds: z.array(z.coerce.number().int().positive()).max(20).optional(),
  tagSlugs: z.array(z.string().trim().min(1).max(255)).max(20).optional(),
  published: z.boolean().optional(),
});
export type UpdateVideoMetadataSchemaType = z.infer<typeof UpdateVideoMetadataSchema>;

/** Source dimensions sent by the client after reading file metadata (for single-quality transcode). */
export const FinalizeVideoUploadSchema = z.object({
  width: z.coerce.number().int().positive().max(7680).optional(),
  height: z.coerce.number().int().positive().max(4320).optional(),
});
export type FinalizeVideoUploadSchemaType = z.infer<typeof FinalizeVideoUploadSchema>;
