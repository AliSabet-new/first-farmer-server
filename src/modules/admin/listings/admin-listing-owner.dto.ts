import { z } from "zod";

import { formBoolean } from "@/common/utils/form-boolean";
import { iranPhoneSchema } from "@/common/utils/phone";

/** Shared owner resolve fields for admin listing/product create. */
export const adminListingOwnerCreateFields = {
  userId: z.coerce.number().int().positive().optional(),
  ownerPhone: iranPhoneSchema.optional(),
  ownerFirstName: z.string().trim().max(100).optional().nullable(),
  ownerLastName: z.string().trim().max(100).optional().nullable(),
  /** Aval `send_message` — notify owner by SMS after admin create. Default true. */
  sendSms: formBoolean.optional().default(true),
} as const;

export function refineAdminListingOwner(
  data: {
    userId?: number;
    ownerPhone?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (data.userId != null) return;
  if (!data.ownerPhone) {
    ctx.addIssue({
      code: "custom",
      path: ["ownerPhone"],
      message: "شماره موبایل مالک یا انتخاب کاربر موجود الزامی است.",
    });
  }
}
