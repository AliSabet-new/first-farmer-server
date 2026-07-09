import { z } from "zod";

import { APPROVAL_STATUSES, CONTENT_STATUSES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "publishedAt", "title", "viewCount"] as const;

const jsonStringArray = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return trimmed
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return value;
}, z.array(z.string().trim().min(1).max(255)).max(20).optional());

const jsonNumberArray = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return trimmed
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return value;
}, z.array(z.coerce.number().int().positive()).max(20).optional());

export const AdminArticleListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(CONTENT_STATUSES).optional(),
  tag: z.string().trim().min(1).max(255).optional(),
  authorUserId: z.coerce.number().int().positive().optional(),
});

const articleFields = {
  title: z.string().trim().min(3).max(255),
  excerpt: z.string().trim().max(500).optional().nullable(),
  body: z.string().trim().min(10).max(50000),
  tagIds: jsonNumberArray,
  tagSlugs: jsonStringArray,
  blogPriority: z.coerce.number().int().min(1).max(2).optional().nullable(),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  status: z.enum(CONTENT_STATUSES).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  publishedAt: z.coerce.date().optional().nullable(),
};

export const AdminArticleCreateBody = z.object({
  ...articleFields,
  authorUserId: z.coerce.number().int().positive().optional(),
});

export const AdminArticleUpdateBody = z.object({
  ...articleFields,
  clearCover: z
    .preprocess((value) => value === true || value === "true" || value === 1 || value === "1", z.boolean())
    .optional(),
}).partial();

export const AdminArticleDeleteBodyImageBody = z.object({
  path: z.string().trim().min(1).max(512),
});

export type AdminArticleListQueryType = z.infer<typeof AdminArticleListQuery>;
export type AdminArticleCreateBodyType = z.infer<typeof AdminArticleCreateBody>;
export type AdminArticleUpdateBodyType = z.infer<typeof AdminArticleUpdateBody>;
export type AdminArticleDeleteBodyImageBodyType = z.infer<typeof AdminArticleDeleteBodyImageBody>;
