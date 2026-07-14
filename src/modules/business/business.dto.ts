import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";
import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

export const UpdateMyBusinessSchema = z.object({
  description: z.string().trim().max(5000).nullish(),
  contactPhone: iranPhoneSchema.optional(),
  provinceId: positiveInt("شناسه استان نامعتبر است").optional(),
  cityId: positiveInt("شناسه شهر نامعتبر است").optional(),
  capacityNotes: z.string().trim().max(2000).nullish(),
  coverageNotes: z.string().trim().max(2000).nullish(),
});
export type UpdateMyBusinessSchemaType = z.infer<typeof UpdateMyBusinessSchema>;

export const BusinessPublicListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
});
export type BusinessPublicListQuerySchemaType = z.infer<typeof BusinessPublicListQuerySchema>;

export const BusinessIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
export type BusinessIdParamSchemaType = z.infer<typeof BusinessIdParamSchema>;

export const BusinessSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(220),
});
export type BusinessSlugParamSchemaType = z.infer<typeof BusinessSlugParamSchema>;
