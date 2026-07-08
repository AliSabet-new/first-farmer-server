import { z } from "zod";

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
});
export type ListVideosQuerySchemaType = z.infer<typeof ListVideosQuerySchema>;
