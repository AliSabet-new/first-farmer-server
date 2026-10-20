import { z } from "zod";

import { NOTIFICATION_STATUSES, NOTIFICATION_TYPES } from "@/config/schema";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";

const SORTABLE_FIELDS = ["createdAt", "id", "type", "status"] as const;

const isNotificationImageUrl = (value: string) =>
  /^https?:\/\//i.test(value) || /^\/public\//i.test(value);

const optionalImageUrl = z.preprocess(
  (value) => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (typeof value !== "string") return value;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return toPublicStoragePath(trimmed) ?? trimmed;
  },
  z
    .union([
      z
        .string()
        .max(500)
        .refine(isNotificationImageUrl, "آدرس تصویر معتبر نیست."),
      z.null(),
    ])
    .optional(),
);

export const FindNotificationsQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE_FIELDS).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  type: z.enum(NOTIFICATION_TYPES).optional(),
  status: z.enum(NOTIFICATION_STATUSES).optional(),
  userId: z.coerce.number().int().positive().optional(),
  scope: z.enum(["private", "public"]).optional(),
});

export const CreateNotificationBody = z.object({
  userId: z.coerce.number().int().positive().optional().nullable(),
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string().trim().min(1).max(255),
  message: z.string().trim().min(1).max(5000),
  actionUrl: z.string().trim().max(500).optional().nullable(),
  imageUrl: optionalImageUrl,
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const UpdateNotificationBody = z.object({
  type: z.enum(NOTIFICATION_TYPES).optional(),
  status: z.enum(NOTIFICATION_STATUSES).optional(),
  title: z.string().trim().min(1).max(255).optional(),
  message: z.string().trim().min(1).max(5000).optional(),
  actionUrl: z.string().trim().max(500).optional().nullable(),
  imageUrl: optionalImageUrl,
  metadata: z.record(z.string(), z.unknown()).optional().nullable(),
});

export const AdminNotificationDeleteQuery = z.object({
  hard: z.coerce.boolean().default(true),
});

export const BulkDeleteNotificationsBody = z.object({
  ids: z.array(z.coerce.number().int().positive()).max(500).optional(),
  readOnly: z.coerce.boolean().default(false),
  hard: z.coerce.boolean().default(true),
  type: z.enum(NOTIFICATION_TYPES).optional(),
  status: z.enum(NOTIFICATION_STATUSES).optional(),
  userId: z.coerce.number().int().positive().optional(),
  scope: z.enum(["private", "public"]).optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

export type FindNotificationsQueryType = z.infer<typeof FindNotificationsQuery>;
export type CreateNotificationBodyType = z.infer<typeof CreateNotificationBody>;
export type UpdateNotificationBodyType = z.infer<typeof UpdateNotificationBody>;
export type AdminNotificationDeleteQueryType = z.infer<typeof AdminNotificationDeleteQuery>;
export type BulkDeleteNotificationsBodyType = z.infer<typeof BulkDeleteNotificationsBody>;
