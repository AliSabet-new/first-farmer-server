import { z } from "zod";

import { NOTIFICATION_TYPES } from "@/config/schema";

export const NotificationListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  type: z.enum(NOTIFICATION_TYPES).optional(),
  unreadOnly: z.coerce.boolean().default(false),
});

export const NotificationParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type NotificationListQueryType = z.infer<typeof NotificationListQuery>;
