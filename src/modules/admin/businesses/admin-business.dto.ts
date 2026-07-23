import { z } from "zod";

import {
  BUSINESS_PROFILE_STATUSES,
  EQUIPMENT_OFFERING_KINDS,
  EQUIPMENT_OFFERING_STATUSES,
  SUPPLIER_APPLICATION_CATEGORIES,
} from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "name", "status"] as const;

export const AdminBusinessListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  status: z.enum(BUSINESS_PROFILE_STATUSES).optional(),
  applicationCategory: z.enum(SUPPLIER_APPLICATION_CATEGORIES).optional(),
  equipmentKind: z.enum(EQUIPMENT_OFFERING_KINDS).optional(),
});

export const AdminBusinessStatusBody = z.object({
  status: z.enum(BUSINESS_PROFILE_STATUSES),
});

export const AdminBusinessEquipmentParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  equipmentId: z.coerce.number().int().positive(),
});

export const AdminBusinessEquipmentBody = z
  .object({
    status: z.enum(EQUIPMENT_OFFERING_STATUSES).optional(),
    isAvailable: z.boolean().optional(),
  })
  .refine((data) => data.status !== undefined || data.isAvailable !== undefined, {
    message: "حداقل یک تغییر الزامی است.",
  });

export type AdminBusinessListQueryType = z.infer<typeof AdminBusinessListQuery>;
export type AdminBusinessStatusBodyType = z.infer<typeof AdminBusinessStatusBody>;
export type AdminBusinessEquipmentBodyType = z.infer<typeof AdminBusinessEquipmentBody>;
