import { z } from "zod";

const dateString = z
  .string()
  .trim()
  .regex(/^(\d{4}-\d{2}-\d{2})(\s+\d{2}:\d{2}:\d{2})?$/, "فرمت تاریخ نامعتبر است")
  .optional();

const listBase = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  sortBy: z.enum(["id", "createdAt", "firstName", "phone"]).default("id"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  phone: z.string().trim().min(1).max(20).optional(),
  phone_number: z.string().trim().min(1).max(20).optional(),
  startDate: dateString,
  start_date: dateString,
  endDate: dateString,
  end_date: dateString,
});

export const AdminCrmListQuery = listBase.transform((query) => ({
  page: query.page,
  limit: query.limit,
  sortBy: query.sortBy,
  sortOrder: query.sortOrder,
  phone: query.phone ?? query.phone_number,
  startDate: query.startDate ?? query.start_date,
  endDate: query.endDate ?? query.end_date,
}));

export const AdminCrmExportQuery = listBase
  .extend({
    limit: z.coerce.number().int().min(1).max(50_000).optional(),
  })
  .transform((query) => ({
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
    startDate: query.startDate ?? query.start_date,
    endDate: query.endDate ?? query.end_date,
    limit: query.limit,
  }));

export type AdminCrmListQueryType = z.infer<typeof AdminCrmListQuery>;
export type AdminCrmExportQueryType = z.infer<typeof AdminCrmExportQuery>;
