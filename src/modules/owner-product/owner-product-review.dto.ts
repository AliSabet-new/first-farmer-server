import { z } from "zod";

import { OwnerProductIdParamSchema } from "@modules/owner-product/owner-product.dto";

export const CreateOwnerProductReviewSchema = z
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

export type CreateOwnerProductReviewSchemaType = z.infer<typeof CreateOwnerProductReviewSchema>;

export const OwnerProductReviewParamsSchema = OwnerProductIdParamSchema;
