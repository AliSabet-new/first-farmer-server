import { z } from "zod";

import { ServiceSlugParamSchema } from "@modules/service-providers/service.dto";

/** Phase 1: any authenticated user can submit (pending admin approval). */
export const CreateServiceProfileReviewSchema = z
  .object({
    body: z.string().trim().max(2000).optional(),
    score: z.coerce.number().int().min(1).max(5).optional(),
    replyToId: z.coerce.number().int().positive().optional(),
  })
  .superRefine((data, ctx) => {
    const bodyLength = (data.body ?? "").trim().length;
    const hasScore = (data.score ?? 0) >= 1;

    if (!hasScore && bodyLength < 10) {
      ctx.addIssue({
        code: "custom",
        message: "لطفاً امتیاز دهید یا حداقل ۱۰ کاراکتر بنویسید",
      });
    }
  });

export type CreateServiceProfileReviewSchemaType = z.infer<
  typeof CreateServiceProfileReviewSchema
>;

export const ServiceProfileReviewParamsSchema = ServiceSlugParamSchema;
