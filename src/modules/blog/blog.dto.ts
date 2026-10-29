import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

export const BlogFeedQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  tag: z.string().trim().min(1).max(255).optional(),
  excludeId: positiveInt("شناسه مقاله نامعتبر است").optional(),
  sort: z.enum(["newest", "oldest", "popular"]).default("newest"),
});

export const BlogRecommendedQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(12).default(6),
  excludeId: positiveInt("شناسه مقاله نامعتبر است").optional(),
});

export const BlogPostIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const BlogPodcastGroupSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(255),
});

export type BlogFeedQuerySchemaType = z.infer<typeof BlogFeedQuerySchema>;
export type BlogRecommendedQuerySchemaType = z.infer<typeof BlogRecommendedQuerySchema>;
