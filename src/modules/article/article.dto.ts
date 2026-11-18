import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { APPROVAL_STATUSES, ARTICLE_KINDS, CONTENT_STATUSES } from "@/config/schema/enums";

import { PUBLISHED_WITHIN } from "@modules/listing/listing-feed.utils";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

export const ArticleFeedQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  tag: z.string().trim().min(1).max(255).optional(),
  kind: z.enum(ARTICLE_KINDS).optional(),
  publishedWithin: z.enum(PUBLISHED_WITHIN).optional(),
  sort: z.enum(["newest", "oldest"]).default("newest"),
  ids: z
    .string()
    .trim()
    .min(1)
    .transform((value) =>
      value
        .split(",")
        .map((part) => Number.parseInt(part.trim(), 10))
        .filter((id) => Number.isInteger(id) && id > 0),
    )
    .pipe(z.array(z.number().int().positive()).min(1).max(100))
    .optional(),
});

export const ArticleMineQuerySchema = PaginationQuerySchema.extend({
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(CONTENT_STATUSES).optional(),
});

export const ArticleIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const ArticleSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(255),
});

export const ArticleBreakingNewsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(8),
});

const articleBodyFields = {
  title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
  excerpt: z.string().trim().max(500).optional(),
  body: z.string().trim().min(10, "متن مقاله باید حداقل ۱۰ کاراکتر باشد").max(1_000_000),
  tagSlugs: z.array(z.string().trim().min(1).max(255)).max(20).optional(),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "اسلاگ فقط می‌تواند شامل حروف کوچک انگلیسی، اعداد و خط تیره باشد")
    .optional(),
};

export const CreateArticleSchema = z.object(articleBodyFields);
export const UpdateArticleSchema = CreateArticleSchema.partial();

export type ArticleFeedQuerySchemaType = z.infer<typeof ArticleFeedQuerySchema>;
export type ArticleBreakingNewsQuerySchemaType = z.infer<typeof ArticleBreakingNewsQuerySchema>;
export type ArticleMineQuerySchemaType = z.infer<typeof ArticleMineQuerySchema>;
export type CreateArticleSchemaType = z.infer<typeof CreateArticleSchema>;
export type UpdateArticleSchemaType = z.infer<typeof UpdateArticleSchema>;
