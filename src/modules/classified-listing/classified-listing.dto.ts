import { z } from "zod";

import { formBoolean } from "@/common/utils/form-boolean";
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

export const refineNegotiablePrice = (
  data: { isNegotiable?: boolean; price?: number | null },
  ctx: z.RefinementCtx,
) => {
  if (data.isNegotiable === true) return;
  if (!(typeof data.price === "number" && data.price > 0)) {
    ctx.addIssue({
      code: "custom",
      path: ["price"],
      message: "وقتی قیمت توافقی نیست، قیمت باید بیشتر از صفر باشد.",
    });
  }
};

/** Only validate price when PATCH explicitly includes price or negotiability fields. */
export const refinePartialNegotiablePrice = (
  data: { isNegotiable?: boolean; price?: number | null },
  ctx: z.RefinementCtx,
) => {
  if (data.isNegotiable === undefined && data.price === undefined) return;
  if (data.isNegotiable === true) return;
  refineNegotiablePrice({ isNegotiable: data.isNegotiable ?? false, price: data.price }, ctx);
};

/** PATCH overrides — no `.default()` so omitted keys (e.g. video-only updates) stay omitted. */
export const classifiedListingPatchFieldOverrides = {
  listingType: z.enum(LISTING_TYPES).optional(),
  isFixedPrice: formBoolean.optional(),
  isNegotiable: formBoolean.optional(),
  isExchangeable: formBoolean.optional(),
};

const locationFields = {
  provinceId: positiveInt("انتخاب استان الزامی است"),
  cityId: positiveInt("انتخاب شهر الزامی است"),
  categoryId: positiveInt("انتخاب دسته‌بندی الزامی است"),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional(),
  district: z.string().trim().max(200).optional(),
};

/** Plain object (no refinements) so admin/update schemas can extend safely on Zod v4. */
export const CreateClassifiedListingBaseSchema = z.object({
  title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
  description: z
    .string({ error: "توضیحات الزامی است" })
    .trim()
    .min(10, "توضیحات باید حداقل ۱۰ کاراکتر باشد")
    .max(5000, "توضیحات نباید بیشتر از ۵۰۰۰ کاراکتر باشد"),
  listingType: z.enum(LISTING_TYPES).default("SELL"),
  price: optionalDecimal,
  isFixedPrice: formBoolean.default(false),
  isNegotiable: formBoolean.default(false),
  isExchangeable: formBoolean.default(false),
  /** Schedule go-live (admin). User create defaults to now in service. */
  publishedAt: z.coerce.date().optional(),
  discount: z
    .union([z.literal(""), z.null(), z.undefined(), z.coerce.number().min(0).max(100)])
    .optional()
    .transform((value) => {
      if (value === "" || value === null || value === undefined) return undefined;
      return value;
    }),
  contactPhone: iranPhoneSchema,
  /** Optional Arvan VOD video (already uploaded via the video module) to attach on create. */
  videoPublicId: z.string().trim().uuid().optional(),
  ...locationFields,
});

export const CreateClassifiedListingSchema = CreateClassifiedListingBaseSchema.superRefine(refineNegotiablePrice);
export type CreateClassifiedListingSchemaType = z.infer<typeof CreateClassifiedListingSchema>;

export const UpdateClassifiedListingSchema = CreateClassifiedListingBaseSchema.partial()
  .extend({
    ...classifiedListingPatchFieldOverrides,
    description: z
      .string()
      .trim()
      .min(10, "توضیحات باید حداقل ۱۰ کاراکتر باشد")
      .max(5000)
      .nullish(),
    contactPhone: z.preprocess(
      (value) => (value === "" ? undefined : value),
      iranPhoneSchema.nullish(),
    ),
    keptMediaIds: keptMediaIdsField,
  })
  .superRefine(refinePartialNegotiablePrice);
export type UpdateClassifiedListingSchemaType = z.infer<typeof UpdateClassifiedListingSchema>;

export const ClassifiedFeedQuerySchema = ListingFeedQuerySchema;
export type ClassifiedFeedQuerySchemaType = z.infer<typeof ClassifiedFeedQuerySchema>;

export const ClassifiedMineQuerySchema = ListingMineQuerySchema;
export type ClassifiedMineQuerySchemaType = z.infer<typeof ClassifiedMineQuerySchema>;

export const ClassifiedIdParamSchema = ListingIdParamSchema;
export type ClassifiedIdParamSchemaType = z.infer<typeof ClassifiedIdParamSchema>;
