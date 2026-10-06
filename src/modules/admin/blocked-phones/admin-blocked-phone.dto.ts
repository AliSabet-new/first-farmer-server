import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";

export const AdminBlockedPhoneBody = z.object({
  phone: iranPhoneSchema,
  note: z.string().trim().max(255).optional().nullable(),
});

export const AdminBlockedPhoneListQuery = z.object({
  search: z.string().trim().optional(),
});

export type AdminBlockedPhoneBodyType = z.infer<typeof AdminBlockedPhoneBody>;
export type AdminBlockedPhoneListQueryType = z.infer<typeof AdminBlockedPhoneListQuery>;
