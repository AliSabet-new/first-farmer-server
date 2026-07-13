import { z } from "zod";

import { USER_RESPONSE_STATUSES } from "@/config/schema/enums";

const booleanFromForm = z.preprocess((value) => {
  if (value === "true" || value === true) return true;
  if (value === "false" || value === false) return false;
  return value;
}, z.boolean());

const optionalTrimmedText = (max: number) =>
  z.preprocess(
    (value) => {
      if (value === "" || value === null || value === undefined) return undefined;
      return typeof value === "string" ? value.trim() : value;
    },
    z.string().min(1).max(max).optional(),
  );

export const UserUpdateSchema = z.object({
  firstName: optionalTrimmedText(100),
  lastName: optionalTrimmedText(100),
  email: z
    .union([z.literal(""), z.null(), z.undefined(), z.string().trim().email().max(255)])
    .optional()
    .transform((value) => {
      if (value === "" || value === null || value === undefined) return undefined;
      return value;
    }),
  responseStatus: z.enum(USER_RESPONSE_STATUSES).optional(),
  smsNotificationsEnabled: booleanFromForm.optional(),
});

export type UserUpdateSchemaType = z.infer<typeof UserUpdateSchema>;

export const UserProfileQuerySchema = z.object({
  type: z.enum(["basic", "full"]).default("full"),
});

export type UserProfileQuerySchemaType = z.infer<typeof UserProfileQuerySchema>;
