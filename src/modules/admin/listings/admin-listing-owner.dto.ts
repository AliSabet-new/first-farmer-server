import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";

/** FormData-safe boolean (Aval send_message defaults to true when omitted). */
export const adminFormBoolean = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (value === "true" || value === true || value === "1" || value === 1) return true;
  if (value === "false" || value === false || value === "0" || value === 0) return false;
  return value;
}, z.boolean());

/** Shared owner resolve fields for admin listing/product create. */
export const adminListingOwnerCreateFields = {
  userId: z.coerce.number().int().positive().optional(),
  ownerPhone: iranPhoneSchema.optional(),
  ownerFirstName: z.string().trim().max(100).optional().nullable(),
  ownerLastName: z.string().trim().max(100).optional().nullable(),
  /** Aval `send_message` — notify owner by SMS after admin create. Default true. */
  sendSms: adminFormBoolean.optional().default(true),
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
