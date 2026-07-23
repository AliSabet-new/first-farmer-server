import { z } from "zod";

import {
  EQUIPMENT_OFFERING_KINDS,
  SUPPLIER_APPLICATION_CATEGORIES,
  SUPPLIER_APPLICATION_STATUSES,
} from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "status"] as const;

export const AdminSupplierApplicationListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  status: z.enum(SUPPLIER_APPLICATION_STATUSES).optional(),
  applicationCategory: z.enum(SUPPLIER_APPLICATION_CATEGORIES).optional(),
  equipmentKind: z.enum(EQUIPMENT_OFFERING_KINDS).optional(),
});

export const AdminSupplierApplicationReviewBody = z
  .object({
    status: z.enum(["APPROVED", "REJECTED", "CHANGES_REQUESTED"]),
    rejectReason: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.status === "REJECTED" || data.status === "CHANGES_REQUESTED") &&
      !data.rejectReason?.trim()
    ) {
      ctx.addIssue({
        code: "custom",
        message: data.status === "CHANGES_REQUESTED" ? "توضیح اصلاحات الزامی است." : "دلیل رد درخواست الزامی است.",
        path: ["rejectReason"],
      });
    }
  });

export type AdminSupplierApplicationListQueryType = z.infer<typeof AdminSupplierApplicationListQuery>;
export type AdminSupplierApplicationReviewBodyType = z.infer<typeof AdminSupplierApplicationReviewBody>;
