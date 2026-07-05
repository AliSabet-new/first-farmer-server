import { z } from "zod";

import { USER_RESPONSE_STATUSES } from "@/config/schema/enums";

const booleanFromForm = z.preprocess((value) => {
  if (value === "true" || value === true) return true;
  if (value === "false" || value === false) return false;
  return value;
}, z.boolean());

export const UserUpdateSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
  responseStatus: z.enum(USER_RESPONSE_STATUSES).optional(),
  smsNotificationsEnabled: booleanFromForm.optional(),
});

export type UserUpdateSchemaType = z.infer<typeof UserUpdateSchema>;

export const UserProfileQuerySchema = z.object({
  type: z.enum(["basic", "full"]).default("full"),
});

export type UserProfileQuerySchemaType = z.infer<typeof UserProfileQuerySchema>;
