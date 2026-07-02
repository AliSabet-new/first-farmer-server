import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { REPORT_ENTITY_TYPES } from "@/config/schema/enums";

export const CreateReportSchema = z.object({
  entityType: z.enum(REPORT_ENTITY_TYPES),
  entityId: z.coerce.number().int().positive(),
  description: z.string().trim().min(10, "توضیحات باید حداقل ۱۰ کاراکتر باشد").max(2000),
});

export const UpdateReportSchema = z.object({
  description: z.string().trim().min(10).max(2000),
});

export const ReportIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const ReportMineQuerySchema = PaginationQuerySchema;

export type CreateReportSchemaType = z.infer<typeof CreateReportSchema>;
export type UpdateReportSchemaType = z.infer<typeof UpdateReportSchema>;
export type ReportMineQuerySchemaType = z.infer<typeof ReportMineQuerySchema>;
