import { z } from "zod";

import { PRICE_UNITS } from "@/config/schema/enums";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);
const optionalDecimal = z.coerce.number().nonnegative().optional();

export const CreateProductOfferSchema = z.object({
  catalogProductId: positiveInt("انتخاب محصول الزامی است"),
  price: z.coerce.number().positive("قیمت باید بیشتر از صفر باشد"),
  unit: z.enum(PRICE_UNITS).default("TON"),
  quantityAvailable: optionalDecimal,
  minOrderQty: optionalDecimal,
  /** @deprecated prefer quantityAvailable */
  qty: optionalDecimal,
  /** @deprecated prefer minOrderQty */
  minOrder: optionalDecimal,
  title: z.string().trim().max(255).nullish(),
  description: z.string().trim().max(2000).nullish(),
});
export type CreateProductOfferSchemaType = z.infer<typeof CreateProductOfferSchema>;

export const UpdateProductOfferSchema = CreateProductOfferSchema.partial().extend({
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});
export type UpdateProductOfferSchemaType = z.infer<typeof UpdateProductOfferSchema>;

export const ProductOfferIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
