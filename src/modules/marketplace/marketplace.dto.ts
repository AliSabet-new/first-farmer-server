import { z } from "zod";

import {
  MARKETPLACE_REQUEST_DELIVERY_MODES,
  MARKETPLACE_REQUEST_KINDS,
  MARKETPLACE_REQUEST_PRICE_PREFERENCES,
  MARKETPLACE_REQUEST_VISIBILITIES,
  PRICE_UNITS,
  SUPPLIER_ROLES,
} from "@/config/schema/enums";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);
const optionalDecimal = z.coerce.number().positive().optional();
const parseStringArrayField = <T extends readonly string[]>(allowed: T) =>
  z.preprocess((value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return [];
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [trimmed];
      } catch {
        return trimmed.includes(",") ? trimmed.split(",").map((item) => item.trim()) : [trimmed];
      }
    }
    return [];
  }, z.array(z.enum(allowed)).max(12).optional());

export const CreateMarketplaceRequestSchema = z
  .object({
    visibility: z.enum(MARKETPLACE_REQUEST_VISIBILITIES).default("OPEN_BID"),
    targetBusinessId: z.coerce.number().int().positive().optional(),
    /** Optional legacy field — Meydan-style RFPs are free-text and do not require catalog. */
    catalogProductId: positiveInt("شناسه محصول نامعتبر است").optional(),
    title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
    productType: z.string().trim().min(2, "نوع محصول باید حداقل ۲ کاراکتر باشد").max(255).optional(),
    description: z
      .string({ error: "شرح درخواست الزامی است" })
      .trim()
      .min(10, "شرح درخواست باید حداقل ۱۰ کاراکتر باشد")
      .max(5000, "شرح درخواست نباید بیشتر از ۵۰۰۰ کاراکتر باشد"),
    quantity: z.coerce.number({ error: "مقدار الزامی است" }).positive("مقدار باید بیشتر از صفر باشد"),
    unit: z.enum(PRICE_UNITS).default("TON"),
    provinceId: positiveInt("انتخاب استان الزامی است"),
    cityId: positiveInt("انتخاب شهر تحویل الزامی است"),
    deliveryMode: z.enum(MARKETPLACE_REQUEST_DELIVERY_MODES).default("FLEXIBLE"),
    deadlineAt: z.coerce.date().optional(),
    pricePreference: z.enum(MARKETPLACE_REQUEST_PRICE_PREFERENCES).default("AWAITING_SUPPLIER"),
    budgetPrice: optionalDecimal,
    targetSupplierRoles: parseStringArrayField(SUPPLIER_ROLES),
    activeDays: z.coerce.number().int().min(1).max(90).default(7),
  })
  .superRefine((data, ctx) => {
    if (data.visibility === "DIRECT" && !data.targetBusinessId) {
      ctx.addIssue({
        code: "custom",
        message: "برای درخواست مستقیم، انتخاب تامین‌کننده الزامی است.",
        path: ["targetBusinessId"],
      });
    }

    if (data.deliveryMode === "EXACT_DATE" && !data.deadlineAt) {
      ctx.addIssue({
        code: "custom",
        message: "برای زمان تحویل مشخص، تاریخ دقیق الزامی است.",
        path: ["deadlineAt"],
      });
    }

    if (data.pricePreference === "HAS_PRICE" && !data.budgetPrice) {
      ctx.addIssue({
        code: "custom",
        message: "وقتی قیمت دارید، ثبت مبلغ الزامی است.",
        path: ["budgetPrice"],
      });
    }
  });
export type CreateMarketplaceRequestSchemaType = z.infer<typeof CreateMarketplaceRequestSchema>;

/** Alibaba-style price ask on a specific supplier catalog product. */
export const CreatePriceInquirySchema = z.object({
  supplierProductId: positiveInt("شناسه محصول نامعتبر است"),
  quantity: z.coerce.number({ error: "مقدار الزامی است" }).positive("مقدار باید بیشتر از صفر باشد"),
  description: z
    .string()
    .trim()
    .max(2000, "توضیح نباید بیشتر از ۲۰۰۰ کاراکتر باشد")
    .optional(),
  shareContact: z.coerce.boolean().optional(),
});
export type CreatePriceInquirySchemaType = z.infer<typeof CreatePriceInquirySchema>;

export const ListMarketplaceRequestsQuerySchema = z.object({
  kind: z.enum(MARKETPLACE_REQUEST_KINDS).optional(),
});
export type ListMarketplaceRequestsQuerySchemaType = z.infer<typeof ListMarketplaceRequestsQuerySchema>;

export const CreateMarketplaceProposalSchema = z.object({
  price: z.coerce.number().positive("قیمت باید بیشتر از صفر باشد"),
  message: z.string().trim().max(2000).nullish(),
  deliveryDays: z.coerce.number().int().positive().max(365).optional(),
  availableQty: z.coerce.number().positive("مقدار قابل تأمین باید بیشتر از صفر باشد").optional(),
  businessId: z.coerce.number().int().positive().optional(),
  /** Quote against a specific item in the supplier catalog (preferred). */
  supplierProductId: z.coerce.number().int().positive().optional(),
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

/** Buyer = sent-request orders (user-scoped). Supplier = business-scoped received orders. */
export const ListMyOrdersQuerySchema = z.object({
  role: z.enum(["buyer", "supplier"]).optional(),
});
export type ListMyOrdersQuerySchemaType = z.infer<typeof ListMyOrdersQuerySchema>;
