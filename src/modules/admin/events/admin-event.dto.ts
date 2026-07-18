import { z } from "zod";

const SORTABLE = ["startsAt", "id", "createdAt", "title"] as const;

export const AdminEventListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("startsAt"),
  order: z.enum(["asc", "desc"]).default("asc"),
  search: z.string().trim().min(1).max(100).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  upcomingOnly: z.coerce.boolean().optional(),
});

export const AdminEventBody = z.object({
  title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().optional().nullable(),
  /** Schedule go-live; omitted = publish immediately. */
  publishedAt: z.coerce.date().optional().nullable(),
  location: z.string().trim().max(255).optional().nullable(),
  description: z.string().trim().max(10000).optional().nullable(),
  executor: z.string().trim().max(255).optional().nullable(),
  sponsor: z.string().trim().max(255).optional().nullable(),
  category: z.string().trim().max(100).optional().nullable(),
});

export const AdminEventUpdateBody = AdminEventBody.partial();

export const AdminEventMediaIdParamSchema = z.object({
  mediaId: z.coerce.number().int().positive(),
});

export type AdminEventListQueryType = z.infer<typeof AdminEventListQuery>;
export type AdminEventBodyType = z.infer<typeof AdminEventBody>;
export type AdminEventUpdateBodyType = z.infer<typeof AdminEventUpdateBody>;
