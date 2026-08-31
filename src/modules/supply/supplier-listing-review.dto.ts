import { z } from "zod";

import { SupplierListingIdParamSchema } from "@modules/supply/supplier-listing.dto";

export const CreateSupplierListingReviewSchema = z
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

export type CreateSupplierListingReviewSchemaType = z.infer<typeof CreateSupplierListingReviewSchema>;

export const SupplierListingReviewParamsSchema = SupplierListingIdParamSchema;
