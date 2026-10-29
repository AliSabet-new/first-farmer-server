import { z } from "zod";

const SORTABLE = ["createdAt", "id", "title", "slug", "sortOrder"] as const;

const formBoolean = z.preprocess((value) => {
  if (value === true || value === "true" || value === "1" || value === 1) return true;
  if (
    value === false ||
    value === "false" ||
    value === "0" ||
    value === 0 ||
    value == null ||
    value === ""
  ) {
    return false;
  }
  return value;
}, z.boolean());

const optionalNullableString = (max: number) =>
  z.preprocess((value) => {
    if (value === undefined) return undefined;
    if (value === null || value === "") return null;
    return value;
  }, z.string().trim().max(max).optional().nullable());

export const AdminPodcastGroupListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  sort: z.enum(SORTABLE).default("sortOrder"),
  order: z.enum(["asc", "desc"]).default("asc"),
  search: z.string().trim().min(1).max(100).optional(),
});

const groupFields = {
  title: z.string().trim().min(2).max(255),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[\w\u0600-\u06FF-]+$/, "اسلاگ فقط می‌تواند شامل حروف، اعداد و خط تیره باشد")
    .optional(),
  description: optionalNullableString(2000),
  coverImagePath: optionalNullableString(512),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  isActive: formBoolean.optional(),
  clearCover: formBoolean.optional(),
};

export const AdminPodcastGroupCreateBody = z.object(groupFields);
export const AdminPodcastGroupUpdateBody = z.object(groupFields).partial();

export type AdminPodcastGroupListQueryType = z.infer<typeof AdminPodcastGroupListQuery>;
export type AdminPodcastGroupCreateBodyType = z.infer<typeof AdminPodcastGroupCreateBody>;
export type AdminPodcastGroupUpdateBodyType = z.infer<typeof AdminPodcastGroupUpdateBody>;
