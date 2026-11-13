import { z } from "zod";

import { OWNER_PRODUCT_PROCESS_STATUSES, OWNER_PRODUCT_WEIGHT_UNITS } from "@/config/schema/enums";
import { formBoolean } from "@/common/utils/form-boolean";
import { iranPhoneSchema } from "@/common/utils/phone";
import { refinePartialNegotiablePrice } from "@modules/classified-listing/classified-listing.dto";

import {
  ListingFeedQuerySchema,
  ListingIdParamSchema,
  ListingMineQuerySchema,
} from "@modules/listing/listing-feed.dto";
import { keptMediaIdsField } from "@modules/listing/listing-update-media.dto";
import {
  HARVEST_WINDOW_DAYS_MAX,
  HARVEST_WINDOW_DAYS_MIN,
  usesHarvestWindow,
} from "@modules/owner-product/owner-product-harvest-window.utils";
import {
  PRE_SALE_DAYS_DEFAULT,
  PRE_SALE_DAYS_MAX,
  PRE_SALE_DAYS_MIN,
  normalizePreSaleDays,
} from "@modules/owner-product/owner-product-pre-sale.utils";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

/** Omitted stays omitted. "" and null clear the duration. A number must sit in 1–60. */
export const harvestWindowDaysField = z
  .union([
    z.literal("").transform(() => null),
    z.null(),
    z.coerce
      .number({ error: "مدت تقریبی برداشت نامعتبر است" })
      .int("مدت تقریبی برداشت باید عدد صحیح باشد")
      .min(HARVEST_WINDOW_DAYS_MIN, `حداقل ${HARVEST_WINDOW_DAYS_MIN} روز`)
      .max(HARVEST_WINDOW_DAYS_MAX, `حداکثر ${HARVEST_WINDOW_DAYS_MAX} روز`),
  ])
  .optional();

export const OwnerProductProcessStatusSchema = z.enum(OWNER_PRODUCT_PROCESS_STATUSES);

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

export const refineProcessStatusHarvestDate = (
  data: {
    processStatus?: (typeof OWNER_PRODUCT_PROCESS_STATUSES)[number] | null;
    harvestedAt?: Date | null;
  },
  ctx: z.RefinementCtx,
) => {
  if (data.processStatus === "BEFORE_HARVEST" && !data.harvestedAt) {
    ctx.addIssue({
      code: "custom",
      path: ["harvestedAt"],
      message: "برای وضعیت قبل از برداشت، تاریخ برداشت الزامی است.",
    });
  }
};

export const refineProcessStatusPreSaleDays = (
  data: {
    processStatus?: (typeof OWNER_PRODUCT_PROCESS_STATUSES)[number] | null;
    preSaleDays?: number | null;
  },
  ctx: z.RefinementCtx,
) => {
  if (data.processStatus !== "PRE_SALE") return;
  if (data.preSaleDays == null) return;
  const days = normalizePreSaleDays(data.preSaleDays);
  if (days !== data.preSaleDays) {
    ctx.addIssue({
      code: "custom",
      path: ["preSaleDays"],
      message: `مدت پیش‌فروش باید بین ${PRE_SALE_DAYS_MIN} تا ${PRE_SALE_DAYS_MAX} روز باشد.`,
    });
  }
};

export const refineProcessStatusHarvestDuration = (
  data: {
    processStatus?: (typeof OWNER_PRODUCT_PROCESS_STATUSES)[number] | null;
    harvestWindowDays?: number | null;
  },
  ctx: z.RefinementCtx,
  required: boolean,
) => {
  if (!usesHarvestWindow(data.processStatus)) return;
  if (!required && data.harvestWindowDays === undefined) return;
  if (data.harvestWindowDays == null) {
    ctx.addIssue({
      code: "custom",
      path: ["harvestWindowDays"],
      message: "مدت تقریبی برداشت را وارد کنید.",
    });
  }
};

/** Aval: map required when وضعیت = قبل از برداشت */
export const refineProcessStatusMapLocation = (
  data: {
    processStatus?: (typeof OWNER_PRODUCT_PROCESS_STATUSES)[number] | null;
    latitude?: number | null;
    longitude?: number | null;
  },
  ctx: z.RefinementCtx,
) => {
  if (data.processStatus !== "BEFORE_HARVEST") return;
  if (data.latitude == null || data.longitude == null) {
    ctx.addIssue({
      code: "custom",
      path: ["latitude"],
      message: "موقعیت روی نقشه را انتخاب کنید",
    });
  }
};

/** Aval: آماده برداشت / برداشت شده clear harvest date on save. */
export function shouldClearHarvestedAtForProcessStatus(
  processStatus?: (typeof OWNER_PRODUCT_PROCESS_STATUSES)[number] | null,
) {
  return (
    processStatus === "READY_TO_HARVEST" ||
    processStatus === "HARVESTING" ||
    processStatus === "HARVESTED"
  );
}

/** Plain object (no refinements) so admin/update schemas can extend safely on Zod v4. */
export const CreateOwnerProductBaseSchema = z.object({
  title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
  description: z
    .string({ error: "توضیحات الزامی است" })
    .trim()
    .min(10, "توضیحات باید حداقل ۱۰ کاراکتر باشد")
    .max(5000, "توضیحات نباید بیشتر از ۵۰۰۰ کاراکتر باشد"),
  phone: iranPhoneSchema,
  categoryId: positiveInt("انتخاب دسته‌بندی الزامی است"),
  cityId: positiveInt("انتخاب شهر الزامی است"),
  price: z.coerce.number().nonnegative("قیمت نامعتبر است").optional().default(0),
  weight: z.coerce.number({ error: "مقدار / وزن الزامی است" }).positive("مقدار باید بیشتر از صفر باشد"),
  weightUnit: z.enum(OWNER_PRODUCT_WEIGHT_UNITS).default("KG"),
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
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional(),
  district: z.string().trim().max(200).optional(),
  plantedAt: z.coerce.date().nullish(),
  harvestedAt: z.coerce.date().nullish(),
  processStatus: OwnerProductProcessStatusSchema,
  /** PRE_SALE only: days until stock-inquiry (1–30, default 15). */
  preSaleDays: z.coerce
    .number()
    .int()
    .min(PRE_SALE_DAYS_MIN)
    .max(PRE_SALE_DAYS_MAX)
    .optional()
    .default(PRE_SALE_DAYS_DEFAULT),
  /** مدت تقریبی برداشت for قبل از برداشت / آماده برداشت / در حال برداشت. */
  harvestWindowDays: harvestWindowDaysField,
  /** Optional Arvan VOD video (already uploaded via the video module) to attach on create. */
  videoPublicId: z.string().trim().uuid().optional(),
});

/** PATCH overrides — no `.default()` so omitted keys (e.g. video-only updates) stay omitted. */
export const ownerProductPatchFieldOverrides = {
  price: z.coerce.number().nonnegative("قیمت نامعتبر است").optional(),
  weightUnit: z.enum(OWNER_PRODUCT_WEIGHT_UNITS).optional(),
  isFixedPrice: formBoolean.optional(),
  isNegotiable: formBoolean.optional(),
  isExchangeable: formBoolean.optional(),
  preSaleDays: z.coerce
    .number()
    .int()
    .min(PRE_SALE_DAYS_MIN)
    .max(PRE_SALE_DAYS_MAX)
    .optional(),
  harvestWindowDays: harvestWindowDaysField,
};

export const CreateOwnerProductSchema = CreateOwnerProductBaseSchema.superRefine((data, ctx) => {
  refineNegotiablePrice(data, ctx);
  refineProcessStatusHarvestDate(data, ctx);
  refineProcessStatusPreSaleDays(data, ctx);
  refineProcessStatusHarvestDuration(data, ctx, true);
  refineProcessStatusMapLocation(data, ctx);
});
export type CreateOwnerProductSchemaType = z.infer<typeof CreateOwnerProductSchema>;

export const UpdateOwnerProductSchema = CreateOwnerProductBaseSchema.partial()
  .extend({
    ...ownerProductPatchFieldOverrides,
    description: z
      .string()
      .trim()
      .min(10, "توضیحات باید حداقل ۱۰ کاراکتر باشد")
      .max(5000)
      .nullish(),
    weight: z.coerce.number().positive("مقدار باید بیشتر از صفر باشد").nullish(),
    weightUnit: z.enum(OWNER_PRODUCT_WEIGHT_UNITS).nullish(),
    processStatus: OwnerProductProcessStatusSchema.nullish(),
    preSaleDays: z.coerce
      .number()
      .int()
      .min(PRE_SALE_DAYS_MIN)
      .max(PRE_SALE_DAYS_MAX)
      .nullish(),
    harvestWindowDays: harvestWindowDaysField,
    phone: iranPhoneSchema.nullish(),
    keptMediaIds: keptMediaIdsField,
  })
  .superRefine(refinePartialNegotiablePrice)
  .superRefine((data, ctx) => {
    if (data.processStatus !== undefined || data.harvestedAt !== undefined) {
      refineProcessStatusHarvestDate(
        {
          processStatus: data.processStatus,
          harvestedAt: data.harvestedAt,
        },
        ctx,
      );
    }
    if (data.processStatus !== undefined || data.preSaleDays !== undefined) {
      refineProcessStatusPreSaleDays(
        {
          processStatus: data.processStatus,
          preSaleDays: data.preSaleDays,
        },
        ctx,
      );
    }
    if (data.processStatus !== undefined || data.harvestWindowDays !== undefined) {
      refineProcessStatusHarvestDuration(
        {
          processStatus: data.processStatus,
          harvestWindowDays: data.harvestWindowDays,
        },
        ctx,
        false,
      );
    }
    if (data.processStatus === "BEFORE_HARVEST") {
      // Full creates always send status; on partial updates only enforce when coords are patched
      if (data.latitude !== undefined || data.longitude !== undefined) {
        refineProcessStatusMapLocation(data, ctx);
      }
    }
  });
export type UpdateOwnerProductSchemaType = z.infer<typeof UpdateOwnerProductSchema>;

export const OwnerProductFeedQuerySchema = ListingFeedQuerySchema.omit({ listingType: true }).extend({
  /** Alias used by some clients — same as userId. */
  ownerUserId: positiveInt("شناسه کاربر نامعتبر است").optional(),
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
