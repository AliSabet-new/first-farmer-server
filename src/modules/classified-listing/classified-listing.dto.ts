import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";
import { LISTING_TYPES } from "@/config/schema/enums";

import {
  ListingFeedQuerySchema,
  ListingIdParamSchema,
  ListingMineQuerySchema,
} from "@modules/listing/listing-feed.dto";
import { keptMediaIdsField } from "@modules/listing/listing-update-media.dto";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);
const optionalDecimal = z.coerce.number().nonnegative().optional();

const locationFields = {
  provinceId: positiveInt("انتخاب استان الزامی است"),
  cityId: positiveInt("انتخاب شهر الزامی است"),
  categoryId: positiveInt("انتخاب دسته‌بندی الزامی است"),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional(),
  district: z.string().trim().max(200).optional(),
};

export const CreateClassifiedListingSchema = z.object({
  title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
  description: z.string().trim().max(5000).nullish(),
  listingType: z.enum(LISTING_TYPES).default("SALE"),
  price: optionalDecimal,
  isFixedPrice: z.coerce.boolean().default(true),
  isExchangeable: z.coerce.boolean().default(false),
  discount: z
    .union([z.literal(""), z.null(), z.undefined(), z.coerce.number().min(0).max(100)])
    .optional()
    .transform((value) => {
      if (value === "" || value === null || value === undefined) return undefined;
      return value;
    }),
  contactPhone: iranPhoneSchema.optional(),
  attributes: z.record(z.string(), z.unknown()).nullish(),
  /** Optional Arvan VOD video (already uploaded via the video module) to attach on create. */
  videoPublicId: z.string().trim().uuid().optional(),
  ...locationFields,
});

export type CreateClassifiedListingSchemaType = z.infer<typeof CreateClassifiedListingSchema>;

export const UpdateClassifiedListingSchema = CreateClassifiedListingSchema.partial().extend({
  keptMediaIds: keptMediaIdsField,
});
export type UpdateClassifiedListingSchemaType = z.infer<typeof UpdateClassifiedListingSchema>;

export const ClassifiedFeedQuerySchema = ListingFeedQuerySchema;
export type ClassifiedFeedQuerySchemaType = z.infer<typeof ClassifiedFeedQuerySchema>;

export const ClassifiedMineQuerySchema = ListingMineQuerySchema;
export type ClassifiedMineQuerySchemaType = z.infer<typeof ClassifiedMineQuerySchema>;

export const ClassifiedIdParamSchema = ListingIdParamSchema;
export type ClassifiedIdParamSchemaType = z.infer<typeof ClassifiedIdParamSchema>;
