import { z } from "zod";

import { APPROVAL_STATUSES, ARTICLE_KINDS, CONTENT_STATUSES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "publishedAt", "title", "viewCount"] as const;

export const AdminArticleListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(CONTENT_STATUSES).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  kind: z.enum(ARTICLE_KINDS).optional(),
  tag: z.string().trim().min(1).max(255).optional(),
  authorUserId: z.coerce.number().int().positive().optional(),
});

const articleFields = {
  title: z.string().trim().min(3).max(255),
  excerpt: z.string().trim().max(500).optional().nullable(),
  body: z.string().trim().min(10).max(50000),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  kind: z.enum(ARTICLE_KINDS).optional(),
  tagSlugs: z.array(z.string().trim().min(1).max(255)).max(20).optional(),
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

export const AdminArticleUpdateBody = z.object(articleFields).partial();

export type AdminArticleListQueryType = z.infer<typeof AdminArticleListQuery>;
export type AdminArticleCreateBodyType = z.infer<typeof AdminArticleCreateBody>;
export type AdminArticleUpdateBodyType = z.infer<typeof AdminArticleUpdateBody>;
