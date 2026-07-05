import { z } from "zod";

export const UserUpdateSchema = z.object({
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
});

export type UserUpdateSchemaType = z.infer<typeof UserUpdateSchema>;

export const UserProfileQuerySchema = z.object({
  type: z.enum(["basic", "full"]).default("full"),
});

export type UserProfileQuerySchemaType = z.infer<typeof UserProfileQuerySchema>;
