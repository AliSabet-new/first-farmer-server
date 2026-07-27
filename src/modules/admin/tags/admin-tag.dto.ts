import { z } from "zod";

import { TAG_DISPLAY_STYLES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "name", "slug", "sortOrder", "isBold"] as const;
const ADMIN_TAG_DISPLAY_STYLES = TAG_DISPLAY_STYLES.filter((style) => style !== "BANNER") as [
  "AUTO",
  "BOLD",
  "NORMAL",
];

export const AdminTagListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("sortOrder"),
  order: z.enum(["asc", "desc"]).default("asc"),
  search: z.string().trim().min(1).max(100).optional(),
});

const formBoolean = z.preprocess((value) => {
  if (value === true || value === "true" || value === "1" || value === 1) return true;
  if (value === false || value === "false" || value === "0" || value === 0 || value == null || value === "")
    return false;
  return value;
}, z.boolean());

const tagFields = {
  name: z.string().trim().min(1).max(255),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .regex(/^[\w\u0600-\u06FF-]+$/, "اسلاگ فقط می‌تواند شامل حروف، اعداد و خط تیره باشد")
    .optional(),
  displayStyle: z.enum(ADMIN_TAG_DISPLAY_STYLES).optional(),
  isBold: formBoolean.optional(),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
};

export const AdminTagCreateBody = z.object(tagFields);
export const AdminTagUpdateBody = z.object(tagFields).partial();

export type AdminTagListQueryType = z.infer<typeof AdminTagListQuery>;
export type AdminTagCreateBodyType = z.infer<typeof AdminTagCreateBody>;
export type AdminTagUpdateBodyType = z.infer<typeof AdminTagUpdateBody>;
