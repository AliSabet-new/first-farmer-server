import { z } from "zod";

import { APPROVAL_STATUSES, STATUSES } from "@/config/schema/enums";
import { CreateOwnerProductSchema } from "@modules/owner-product/owner-product.dto";
import {
  adminListingRejectReasonField,
  refineAdminListingApproval,
} from "@modules/admin/listings/admin-listing-approval.dto";

const SORTABLE = ["createdAt", "id", "publishedAt", "approvalStatus"] as const;

export const AdminOwnerProductListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(STATUSES).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
  userId: z.coerce.number().int().positive().optional(),
});

export const AdminOwnerProductUpdateBody = z
  .object({
    ...CreateOwnerProductSchema.partial().shape,
    userId: z.coerce.number().int().positive().optional(),
    approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
    approvalRejectReason: adminListingRejectReasonField,
    status: z.enum(STATUSES).optional(),
    publishedAt: z.coerce.date().optional().nullable(),
  })
  .superRefine(refineAdminListingApproval);

export const AdminOwnerProductCreateBody = CreateOwnerProductSchema.extend({
  userId: z.coerce.number().int().positive(),
});

export type AdminOwnerProductListQueryType = z.infer<typeof AdminOwnerProductListQuery>;
export type AdminOwnerProductUpdateBodyType = z.infer<typeof AdminOwnerProductUpdateBody>;
export type AdminOwnerProductCreateBodyType = z.infer<typeof AdminOwnerProductCreateBody>;
