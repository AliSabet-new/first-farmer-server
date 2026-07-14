import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { APPROVAL_STATUSES, LISTING_TYPES, STATUSES } from "@/config/schema/enums";

import { PUBLISHED_WITHIN } from "@modules/listing/listing-feed.utils";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

export const ListingFeedQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  categoryId: positiveInt("شناسه دسته‌بندی نامعتبر است").optional(),
  provinceId: positiveInt("شناسه استان نامعتبر است").optional(),
  cityId: positiveInt("شناسه شهر نامعتبر است").optional(),
  userId: positiveInt("شناسه کاربر نامعتبر است").optional(),
  listingType: z.enum(LISTING_TYPES).optional(),
  publishedWithin: z.enum(PUBLISHED_WITHIN).optional(),
  sort: z.enum(["newest", "oldest"]).default("newest"),
  promotion: z.enum(["quick_sale"]).optional(),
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

export type ListingFeedQuerySchemaType = z.infer<typeof ListingFeedQuerySchema>;

export const ListingMineQuerySchema = PaginationQuerySchema.extend({
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  businessId: z.coerce.number().int().positive().optional(),
});

export type ListingMineQuerySchemaType = z.infer<typeof ListingMineQuerySchema>;

export const ListingIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type ListingIdParamSchemaType = z.infer<typeof ListingIdParamSchema>;

export const ListingVisibilitySchema = z.object({
  status: z.enum(STATUSES),
});

export type ListingVisibilitySchemaType = z.infer<typeof ListingVisibilitySchema>;

export const ListingRecentQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(24).default(8),
});

export type ListingRecentQuerySchemaType = z.infer<typeof ListingRecentQuerySchema>;
