import { z } from "zod";

const SORTABLE = ["createdAt", "id", "name", "slug"] as const;

export const AdminTagListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("name"),
  order: z.enum(["asc", "desc"]).default("asc"),
  search: z.string().trim().min(1).max(100).optional(),
});

const tagFields = {
  name: z.string().trim().min(1).max(255),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[\w\u0600-\u06FF-]+$/, "اسلاگ فقط می‌تواند شامل حروف، اعداد و خط تیره باشد")
    .optional(),
};

export const AdminTagCreateBody = z.object(tagFields);
export const AdminTagUpdateBody = z.object(tagFields).partial();

export type AdminTagListQueryType = z.infer<typeof AdminTagListQuery>;
export type AdminTagCreateBodyType = z.infer<typeof AdminTagCreateBody>;
export type AdminTagUpdateBodyType = z.infer<typeof AdminTagUpdateBody>;
