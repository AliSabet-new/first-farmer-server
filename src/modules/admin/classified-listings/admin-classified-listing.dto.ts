import { z } from "zod";

import { APPROVAL_STATUSES, LISTING_TYPES, STATUSES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "publishedAt", "approvalStatus"] as const;

export const AdminClassifiedListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(STATUSES).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  userId: z.coerce.number().int().positive().optional(),
  listingType: z.enum(LISTING_TYPES).optional(),
});

export const AdminClassifiedUpdateBody = z.object({
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(STATUSES).optional(),
  publishedAt: z.coerce.date().optional().nullable(),
  title: z.string().trim().min(3).max(255).optional(),
  description: z.string().trim().max(5000).optional().nullable(),
});

export type AdminClassifiedListQueryType = z.infer<typeof AdminClassifiedListQuery>;
export type AdminClassifiedUpdateBodyType = z.infer<typeof AdminClassifiedUpdateBody>;
