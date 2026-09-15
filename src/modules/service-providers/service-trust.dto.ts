import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import {
  SERVICE_TRUST_LEVELS,
  SUPPLIER_TRUST_VERIFICATION_STATUSES,
} from "@/config/schema/enums";

export {
  CreateSpecialtyTrustVerificationSchema,
  type CreateSpecialtyTrustVerificationSchemaType,
} from "@modules/business/supplier-trust.dto";

export const AdminServiceTrustListQuery = PaginationQuerySchema.extend({
  status: z.enum(SUPPLIER_TRUST_VERIFICATION_STATUSES).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(["createdAt", "id", "status"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});
export type AdminServiceTrustListQueryType = z.infer<typeof AdminServiceTrustListQuery>;

export const AdminServiceTrustReviewBody = z
  .object({
    status: z.enum(["APPROVED", "REJECTED", "CHANGES_REQUESTED"]),
    rejectReason: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "APPROVED") return;

    const reason = data.rejectReason?.trim() ?? "";
    if (!reason) {
      ctx.addIssue({
        code: "custom",
        message:
          data.status === "CHANGES_REQUESTED"
            ? "توضیح اصلاحات برای خدمات‌دهنده الزامی است."
            : "دلیل رد درخواست برای خدمات‌دهنده الزامی است.",
        path: ["rejectReason"],
      });
      return;
    }
    if (reason.length < 3) {
      ctx.addIssue({
        code: "custom",
        message: "توضیح باید حداقل ۳ کاراکتر باشد.",
        path: ["rejectReason"],
      });
    }
  });
export type AdminServiceTrustReviewBodyType = z.infer<typeof AdminServiceTrustReviewBody>;

export const AdminSetServiceTrustLevelBody = z.object({
  trustLevel: z.coerce
    .number()
    .int()
    .refine((value): value is (typeof SERVICE_TRUST_LEVELS)[number] =>
      (SERVICE_TRUST_LEVELS as readonly number[]).includes(value),
    ),
  note: z.string().trim().max(1000).optional(),
});
export type AdminSetServiceTrustLevelBodyType = z.infer<typeof AdminSetServiceTrustLevelBody>;
