import { z } from "zod";

import { APPROVAL_STATUSES, MARKETPLACE_REQUEST_STATUSES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "status", "approvalStatus"] as const;

export const AdminMarketplaceRequestListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(MARKETPLACE_REQUEST_STATUSES).optional(),
});

export const AdminMarketplaceRequestApprovalBody = z
  .object({
    approvalStatus: z.enum(["APPROVED", "REJECTED"]),
    note: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.approvalStatus === "REJECTED" && !data.note?.trim()) {
      ctx.addIssue({
        code: "custom",
        message: "دلیل رد درخواست الزامی است.",
        path: ["note"],
      });
    }
  });

export type AdminMarketplaceRequestListQueryType = z.infer<typeof AdminMarketplaceRequestListQuery>;
export type AdminMarketplaceRequestApprovalBodyType = z.infer<
  typeof AdminMarketplaceRequestApprovalBody
>;
