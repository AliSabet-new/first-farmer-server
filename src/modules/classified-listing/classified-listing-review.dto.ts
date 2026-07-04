import { z } from "zod";

import { ClassifiedIdParamSchema } from "@modules/classified-listing/classified-listing.dto";

export const CreateClassifiedReviewSchema = z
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

    if (bodyLength > 0 && bodyLength < 10) {
      ctx.addIssue({
        code: "custom",
        message: "نظر باید حداقل ۱۰ کاراکتر باشد",
      });
    }
  });

export type CreateClassifiedReviewSchemaType = z.infer<typeof CreateClassifiedReviewSchema>;

export const ClassifiedReviewParamsSchema = ClassifiedIdParamSchema;
