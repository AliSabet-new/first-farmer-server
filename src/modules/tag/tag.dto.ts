import { z } from "zod";

export const TagListQuerySchema = z.object({
  search: z.string().trim().min(1).max(100).optional(),
});

export const AdminCreateTagBodySchema = z.object({
  name: z.string().trim().min(1).max(255),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[\w\u0600-\u06FF-]+$/)
    .optional(),
});

export type TagListQuerySchemaType = z.infer<typeof TagListQuerySchema>;
export type AdminCreateTagBodySchemaType = z.infer<typeof AdminCreateTagBodySchema>;
