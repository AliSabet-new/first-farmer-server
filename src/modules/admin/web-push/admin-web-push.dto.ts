import { z } from "zod";

import { PaginationQuerySchema } from "@/common";

export const AdminSendWebPushSchema = z
  .object({
    audience: z.enum(["public", "user"]),
    userId: z.coerce.number().int().positive().optional(),
    phone: z.string().trim().max(20).optional(),
    title: z.string().trim().min(1).max(80),
    message: z.string().trim().min(1).max(240),
    actionUrl: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.audience === "public" || data.userId != null || Boolean(data.phone?.trim()), {
    message: "برای اعلان شخصی، شماره یا شناسه کاربر لازم است.",
  });

export type AdminSendWebPushSchemaType = z.infer<typeof AdminSendWebPushSchema>;

export const AdminWebPushSubscribersQuery = PaginationQuerySchema.extend({
  search: z.string().trim().max(80).optional(),
});

export type AdminWebPushSubscribersQueryType = z.infer<typeof AdminWebPushSubscribersQuery>;
