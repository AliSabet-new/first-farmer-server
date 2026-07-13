import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";

import {
  ListingFeedQuerySchema,
  ListingIdParamSchema,
  ListingMineQuerySchema,
} from "@modules/listing/listing-feed.dto";
import { keptMediaIdsField } from "@modules/listing/listing-update-media.dto";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

export const CreateOwnerProductSchema = z.object({
  title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
  description: z.string().trim().max(5000).nullish(),
  phone: iranPhoneSchema,
  categoryId: positiveInt("انتخاب دسته‌بندی الزامی است"),
  cityId: positiveInt("انتخاب شهر الزامی است"),
  price: z.coerce.number().nonnegative("قیمت نامعتبر است"),
  weight: z.coerce.number().positive("وزن باید بیشتر از صفر باشد").nullish(),
  isFixedPrice: z.coerce.boolean().default(true),
  isExchangeable: z.coerce.boolean().default(false),
  discount: z
    .union([z.literal(""), z.null(), z.undefined(), z.coerce.number().min(0).max(100)])
    .optional()
    .transform((value) => {
      if (value === "" || value === null || value === undefined) return undefined;
      return value;
    }),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional(),
  district: z.string().trim().max(200).optional(),
  plantedAt: z.coerce.date().nullish(),
  harvestedAt: z.coerce.date().nullish(),
  /** Optional Arvan VOD video (already uploaded via the video module) to attach on create. */
  videoPublicId: z.string().trim().uuid().optional(),
});

export type CreateOwnerProductSchemaType = z.infer<typeof CreateOwnerProductSchema>;

export const UpdateOwnerProductSchema = CreateOwnerProductSchema.partial().extend({
  keptMediaIds: keptMediaIdsField,
});
export type UpdateOwnerProductSchemaType = z.infer<typeof UpdateOwnerProductSchema>;

export const OwnerProductFeedQuerySchema = ListingFeedQuerySchema.omit({ listingType: true }).extend({
  /** Only products that have map coordinates (lat + lng). */
  hasLocation: z
    .union([z.literal("1"), z.literal("true"), z.literal("yes"), z.coerce.boolean()])
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      if (typeof value === "boolean") return value;
      return value === "1" || value === "true" || value === "yes";
    }),
});
export type OwnerProductFeedQuerySchemaType = z.infer<typeof OwnerProductFeedQuerySchema>;

export const OwnerProductMineQuerySchema = ListingMineQuerySchema;
export type OwnerProductMineQuerySchemaType = z.infer<typeof OwnerProductMineQuerySchema>;

export const OwnerProductIdParamSchema = ListingIdParamSchema;
export type OwnerProductIdParamSchemaType = z.infer<typeof OwnerProductIdParamSchema>;
