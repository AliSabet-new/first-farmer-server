import { z } from "zod";

import { MARKETPLACE_REQUEST_VISIBILITIES, PRICE_UNITS } from "@/config/schema/enums";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);
const optionalDecimal = z.coerce.number().positive().optional();

export const CreateMarketplaceRequestSchema = z
  .object({
    visibility: z.enum(MARKETPLACE_REQUEST_VISIBILITIES).default("OPEN_BID"),
    targetBusinessId: z.coerce.number().int().positive().optional(),
    /** Optional legacy field — Meydan-style RFPs are free-text and do not require catalog. */
    catalogProductId: positiveInt("شناسه محصول نامعتبر است").optional(),
    title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
    description: z
      .string({ error: "شرح درخواست الزامی است" })
      .trim()
      .min(10, "شرح درخواست باید حداقل ۱۰ کاراکتر باشد")
      .max(5000, "شرح درخواست نباید بیشتر از ۵۰۰۰ کاراکتر باشد"),
    quantity: z.coerce.number({ error: "مقدار الزامی است" }).positive("مقدار باید بیشتر از صفر باشد"),
    unit: z.enum(PRICE_UNITS).default("TON"),
    provinceId: positiveInt("انتخاب استان الزامی است"),
    cityId: positiveInt("انتخاب شهر تحویل الزامی است"),
    deadlineAt: z.coerce.date().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.visibility === "DIRECT" && !data.targetBusinessId) {
      ctx.addIssue({
        code: "custom",
        message: "برای درخواست مستقیم، انتخاب تامین‌کننده الزامی است.",
        path: ["targetBusinessId"],
      });
    }
  });
export type CreateMarketplaceRequestSchemaType = z.infer<typeof CreateMarketplaceRequestSchema>;

export const CreateMarketplaceProposalSchema = z.object({
  price: z.coerce.number().positive("قیمت باید بیشتر از صفر باشد"),
  message: z.string().trim().max(2000).nullish(),
  deliveryDays: z.coerce.number().int().positive().max(365).optional(),
  availableQty: optionalDecimal,
  businessId: z.coerce.number().int().positive().optional(),
});
export type CreateMarketplaceProposalSchemaType = z.infer<typeof CreateMarketplaceProposalSchema>;

export const MarketplaceRequestIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const MarketplaceProposalIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const MarketplaceOrderIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const UpdateMarketplaceOrderStatusSchema = z.object({
  status: z.enum(["CONFIRMED", "COMPLETED", "CANCELLED"]),
});
export type UpdateMarketplaceOrderStatusSchemaType = z.infer<typeof UpdateMarketplaceOrderStatusSchema>;
