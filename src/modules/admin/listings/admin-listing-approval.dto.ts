import { z } from "zod";

import type { APPROVAL_STATUSES } from "@/config/schema/enums";

type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const adminListingRejectReasonField = z
  .string()
  .trim()
  .max(2000, "دلیل رد حداکثر ۲۰۰۰ کاراکتر است")
  .optional()
  .nullable();

export const refineAdminListingApproval = (
  data: { approvalStatus?: ApprovalStatus; approvalRejectReason?: string | null },
  ctx: z.RefinementCtx,
) => {
  if (data.approvalStatus !== "REJECTED") return;

  const reason = data.approvalRejectReason?.trim();
  if (!reason || reason.length < 3) {
    ctx.addIssue({
      code: "custom",
      message: "برای رد آگهی/محصول، وارد کردن دلیل (حداقل ۳ کاراکتر) الزامی است.",
      path: ["approvalRejectReason"],
    });
  }
};
