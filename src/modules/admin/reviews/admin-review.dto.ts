import { z } from "zod";

import { APPROVAL_STATUSES, LISTING_ENTITY_TYPES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "approvalStatus", "score"] as const;

export const AdminReviewListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  entityType: z.enum(LISTING_ENTITY_TYPES).optional(),
  entityId: z.coerce.number().int().positive().optional(),
  userId: z.coerce.number().int().positive().optional(),
});

export const AdminReviewUpdateBody = z.object({
  approvalStatus: z.enum(APPROVAL_STATUSES),
});

export type AdminReviewListQueryType = z.infer<typeof AdminReviewListQuery>;
export type AdminReviewUpdateBodyType = z.infer<typeof AdminReviewUpdateBody>;
