import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { formBoolean } from "@/common/utils/form-boolean";
import {
  SERVICE_CATEGORIES,
  SERVICE_PRESENCE_SOURCES,
  SERVICE_PRESENCE_STATUSES,
  SERVICE_PRICING_BASES,
  SERVICE_REQUEST_KINDS,
  SERVICE_REQUEST_STATUSES,
  SERVICE_AVAILABILITY_SLOT_STATUSES,
  STATUSES,
  APPROVAL_STATUSES,
} from "@/config/schema/enums";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";

const emptyToNull = z.literal("").transform(() => null);

const specialtyJsonField = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return value;
  }
}, z.record(z.string(), z.unknown()).default({}));

/* ─── Category / hub ─────────────────────────────────────────────────────── */

export const ServiceCategoryParamSchema = z.object({
  category: z.string().trim().min(1).max(64),
});

export const ServiceIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const ServicePublicIdParamSchema = z.object({
  publicId: z.string().uuid(),
});

export const ServiceSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(220),
});

export const PublicServiceProviderQuerySchema = PaginationQuerySchema.extend({
  category: z.enum(SERVICE_CATEGORIES).optional(),
  cityId: z.coerce.number().int().positive().optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(["default", "newest", "experience", "rating"]).optional(),
  crop: z.string().trim().max(120).optional(),
  intent: z.enum(["BUY_INVENTORY", "RESERVE_CAPACITY", "RENT_SPACE"]).optional(),
  hasStock: formBoolean.optional(),
  hasCapacity: formBoolean.optional(),
  plantKind: z.enum(["SEEDLING", "SAPLING", "POTTED_PLANT"]).optional(),
  growingSystem: z.enum(["SOIL", "HYDROPONIC", "SOILLESS", "NFT", "POT"]).optional(),
  supplyMode: z.enum(["STOCK", "SEED_TO_SEEDLING"]).optional(),
  verified: formBoolean.optional(),
  labTest: z.enum(["SOIL", "WATER", "NUTRIENT"]).optional(),
  forceOriginal: z
    .union([z.literal("1"), z.literal("true"), z.literal("0"), z.literal("false"), z.boolean()])
    .optional()
    .transform((value) => value === true || value === "1" || value === "true"),
});
export type PublicServiceProviderQuerySchemaType = z.infer<typeof PublicServiceProviderQuerySchema>;

export const PublicServiceSuggestQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  category: z.enum(SERVICE_CATEGORIES).optional(),
  limit: z.coerce.number().int().min(1).max(8).optional(),
  forceOriginal: z
    .union([z.literal("1"), z.literal("true"), z.literal("0"), z.literal("false"), z.boolean()])
    .optional()
    .transform((value) => value === true || value === "1" || value === "true"),
});
export type PublicServiceSuggestQuerySchemaType = z.infer<
  typeof PublicServiceSuggestQuerySchema
>;

/* ─── Offerings ──────────────────────────────────────────────────────────── */

export const CreateServiceOfferingSchema = z.object({
  category: z.enum(SERVICE_CATEGORIES),
  title: z.string().trim().min(3).max(255),
  description: z.string().trim().max(4000).optional().nullable().or(emptyToNull),
  status: z.enum(STATUSES).optional(),
  isAvailable: formBoolean.optional(),
  includesOperator: formBoolean.optional(),
  pricingBasis: z.enum(SERVICE_PRICING_BASES).default("PER_HECTARE"),
  priceRate: z.coerce.number().positive().optional().nullable(),
  priceNegotiable: formBoolean.optional(),
  currency: z.string().trim().min(3).max(8).default("IRR"),
  specialtyJson: specialtyJsonField,
  sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
  publish: formBoolean.optional(),
});
export type CreateServiceOfferingSchemaType = z.infer<typeof CreateServiceOfferingSchema>;

export const UpdateServiceOfferingSchema = CreateServiceOfferingSchema.partial().extend({
  category: z.enum(SERVICE_CATEGORIES).optional(),
});
export type UpdateServiceOfferingSchemaType = z.infer<typeof UpdateServiceOfferingSchema>;

export const ServiceOfferingMineQuerySchema = PaginationQuerySchema.extend({
  category: z.enum(SERVICE_CATEGORIES).optional(),
  status: z.enum(STATUSES).optional(),
  isAvailable: formBoolean.optional(),
});
export type ServiceOfferingMineQuerySchemaType = z.infer<typeof ServiceOfferingMineQuerySchema>;

export const PublicServiceOfferingQuerySchema = PaginationQuerySchema.extend({
  cityId: z.coerce.number().int().positive().optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  availableOnly: formBoolean.optional(),
  search: z.string().trim().max(100).optional(),
  pricingBasis: z.enum(SERVICE_PRICING_BASES).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(500).optional(),
  sort: z.enum(["default", "newest", "price_asc", "price_desc", "distance"]).optional(),
});
export type PublicServiceOfferingQuerySchemaType = z.infer<typeof PublicServiceOfferingQuerySchema>;

export const ServiceMarkersQuerySchema = z.object({
  minLat: z.coerce.number().min(-90).max(90).optional(),
  maxLat: z.coerce.number().min(-90).max(90).optional(),
  minLng: z.coerce.number().min(-180).max(180).optional(),
  maxLng: z.coerce.number().min(-180).max(180).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(300).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});
export type ServiceMarkersQuerySchemaType = z.infer<typeof ServiceMarkersQuerySchema>;

export const PublicAvailabilityQuerySchema = z.object({
  serviceProfileId: z.coerce.number().int().positive(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
export type PublicAvailabilityQuerySchemaType = z.infer<typeof PublicAvailabilityQuerySchema>;

/* ─── Presence ───────────────────────────────────────────────────────────── */

export const UpsertServicePresenceSchema = z
  .object({
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    accuracyM: z.coerce.number().min(0).max(5000).optional().nullable(),
    heading: z.coerce.number().min(0).max(360).optional().nullable(),
    speedKmh: z.coerce.number().min(0).max(300).optional().nullable(),
    status: z.enum(SERVICE_PRESENCE_STATUSES).optional(),
    source: z.enum(SERVICE_PRESENCE_SOURCES).optional(),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.latitude != null;
    const hasLng = data.longitude != null;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        path: ["latitude"],
        message: "عرض و طول جغرافیایی باید با هم ارسال شوند.",
      });
    }
  });
export type UpsertServicePresenceSchemaType = z.infer<typeof UpsertServicePresenceSchema>;

export const PatchPresenceStatusSchema = z.object({
  status: z.enum(SERVICE_PRESENCE_STATUSES),
});
export type PatchPresenceStatusSchemaType = z.infer<typeof PatchPresenceStatusSchema>;

export const PatchPresenceSharingSchema = z.object({
  presenceSharingEnabled: formBoolean,
});
export type PatchPresenceSharingSchemaType = z.infer<typeof PatchPresenceSharingSchema>;

/* ─── Calendar / outages (MVP) ───────────────────────────────────────────── */

export const ListAvailabilitySlotsQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(SERVICE_AVAILABILITY_SLOT_STATUSES).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(400).default(100),
});
export type ListAvailabilitySlotsQuerySchemaType = z.infer<typeof ListAvailabilitySlotsQuerySchema>;

export const CreateAvailabilitySlotSchema = z
  .object({
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    status: z.enum(["FREE", "BLOCKED", "BOOKED"] as const).default("FREE"),
    note: z.string().trim().max(500).optional().nullable().or(emptyToNull),
  })
  .superRefine((data, ctx) => {
    if (data.endsAt.getTime() <= data.startsAt.getTime()) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "پایان باید بعد از شروع باشد." });
    }
  });
export type CreateAvailabilitySlotSchemaType = z.infer<typeof CreateAvailabilitySlotSchema>;

/** Zod v4 forbids `.partial()` on refined schemas — keep fields + refine separately. */
const AvailabilitySlotUpdateFieldsSchema = z.object({
  startsAt: z.coerce.date().optional(),
  endsAt: z.coerce.date().optional(),
  status: z.enum(["FREE", "BLOCKED", "BOOKED"] as const).optional(),
  note: z.string().trim().max(500).optional().nullable().or(emptyToNull),
});

export const UpdateAvailabilitySlotSchema = AvailabilitySlotUpdateFieldsSchema.superRefine(
  (data, ctx) => {
    if (
      data.startsAt != null &&
      data.endsAt != null &&
      data.endsAt.getTime() <= data.startsAt.getTime()
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "پایان باید بعد از شروع باشد.",
      });
    }
  },
);
export type UpdateAvailabilitySlotSchemaType = z.infer<typeof UpdateAvailabilitySlotSchema>;

export const CreateEquipmentOutageSchema = z
  .object({
    startsAt: z.coerce.date(),
    endsAt: z.coerce.date(),
    reason: z.string().trim().max(2000).optional().nullable().or(emptyToNull),
  })
  .superRefine((data, ctx) => {
    if (data.endsAt.getTime() <= data.startsAt.getTime()) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "پایان باید بعد از شروع باشد." });
    }
  });
export type CreateEquipmentOutageSchemaType = z.infer<typeof CreateEquipmentOutageSchema>;

export const RescheduleWindowSchema = z
  .object({
    proposedWindowFrom: z.coerce.date(),
    proposedWindowTo: z.coerce.date(),
  })
  .superRefine((data, ctx) => {
    if (data.proposedWindowTo.getTime() <= data.proposedWindowFrom.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["proposedWindowTo"],
        message: "پایان باید بعد از شروع باشد.",
      });
    }
  });
export type RescheduleWindowSchemaType = z.infer<typeof RescheduleWindowSchema>;

/** Farmer confirm can omit dates and use the provider's stored proposal. */
export const ConfirmRescheduleSchema = z
  .object({
    proposedWindowFrom: z.coerce.date().optional(),
    proposedWindowTo: z.coerce.date().optional(),
  })
  .superRefine((data, ctx) => {
    const from = data.proposedWindowFrom;
    const to = data.proposedWindowTo;
    if ((from == null) !== (to == null)) {
      ctx.addIssue({
        code: "custom",
        path: ["proposedWindowTo"],
        message: "شروع و پایان باید با هم ارسال شوند.",
      });
      return;
    }
    if (from != null && to != null && to.getTime() <= from.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["proposedWindowTo"],
        message: "پایان باید بعد از شروع باشد.",
      });
    }
  });
export type ConfirmRescheduleSchemaType = z.infer<typeof ConfirmRescheduleSchema>;

/* ─── Requests / quotes ──────────────────────────────────────────────────── */

export const CreateServiceRequestSchema = z.preprocess(
  (raw) => {
    if (raw == null || typeof raw !== "object" || Array.isArray(raw)) return raw;
    const input = { ...(raw as Record<string, unknown>) };

    if (input.targetServiceProfileId == null && input.targetBusinessId != null) {
      input.targetServiceProfileId = input.targetBusinessId;
    }
    delete input.targetBusinessId;

    // One request shape: targeting is optional. Kind is derived for DB enum only.
    const hasTarget =
      input.targetServiceProfileId != null || input.targetOfferingId != null;
    if (typeof input.visibility === "string" && input.visibility === "DIRECT") {
      // Legacy clients may send visibility without a target — keep as targeted only if target present.
    }
    delete input.visibility;
    input.kind = hasTarget ? "DIRECT_INQUIRY" : "OPEN_REQUEST";

    return input;
  },
  z
    .object({
      category: z.enum(SERVICE_CATEGORIES),
      /** @deprecated Derived from target — accepted for compat, overwritten on create. */
      kind: z.enum(SERVICE_REQUEST_KINDS).default("OPEN_REQUEST"),
      targetServiceProfileId: z.coerce.number().int().positive().optional().nullable(),
      targetOfferingId: z.coerce.number().int().positive().optional().nullable(),
      /** Optional — server fills a category default when omitted. */
      title: z.string().trim().min(3).max(255).optional().nullable().or(emptyToNull),
      description: z.string().trim().max(4000).optional().nullable().or(emptyToNull),
      cityId: z.coerce.number().int().positive().optional().nullable(),
      jobLatitude: z.coerce.number().min(-90).max(90).optional().nullable(),
      jobLongitude: z.coerce.number().min(-180).max(180).optional().nullable(),
      jobAddress: z.string().trim().max(500).optional().nullable().or(emptyToNull),
      windowFrom: z.coerce.date().optional().nullable(),
      windowTo: z.coerce.date().optional().nullable(),
      windowFlexible: formBoolean.optional(),
      areaHectare: z.coerce.number().positive().optional().nullable(),
      estimatedDurationHours: z.coerce.number().positive().optional().nullable(),
      preferredPricingBasis: z.enum(SERVICE_PRICING_BASES).optional().nullable(),
      budgetAmount: z.coerce.number().positive().optional().nullable(),
      specialtyJson: specialtyJsonField,
      deadlineAt: z.coerce.date().optional().nullable(),
    })
    .superRefine((data, ctx) => {
      const hasLat = data.jobLatitude != null;
      const hasLng = data.jobLongitude != null;
      if (hasLat !== hasLng) {
        ctx.addIssue({
          code: "custom",
          path: ["jobLatitude"],
          message: "عرض و طول جغرافیایی محل کار باید با هم ارسال شوند.",
        });
      }
      const config = getServiceCategoryConfig(data.category);
      if (config.locationPolicy === "LIVE" && (!hasLat || !hasLng)) {
        ctx.addIssue({
          code: "custom",
          path: ["jobLatitude"],
          message: "موقعیت محل کار روی نقشه برای این دسته خدمات الزامی است.",
        });
      }
      const isOpen =
        data.targetServiceProfileId == null && data.targetOfferingId == null;
      if (
        config.locationPolicy === "NONE" &&
        isOpen &&
        (data.cityId == null || data.cityId <= 0)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["cityId"],
          message: "شهر محل نمونه‌گیری برای درخواست عمومی آزمایشگاه الزامی است.",
        });
      }
      if (data.windowFrom) {
        const fromMs = new Date(data.windowFrom).getTime();
        if (!Number.isNaN(fromMs) && fromMs < startOfTehranTodayMs()) {
          ctx.addIssue({
            code: "custom",
            path: ["windowFrom"],
            message: "نمی‌توانید روز گذشته را برای درخواست خدمت انتخاب کنید.",
          });
        }
      }
    }),
);

/** Local calendar midnight for «today» in Asia/Tehran (ms since epoch). */
function startOfTehranTodayMs(): number {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return new Date(`${ymd}T00:00:00+03:30`).getTime();
}
export type CreateServiceRequestSchemaType = z.infer<typeof CreateServiceRequestSchema>;

export const ServiceRequestMineQuerySchema = PaginationQuerySchema.extend({
  category: z.enum(SERVICE_CATEGORIES).optional(),
  status: z.enum(SERVICE_REQUEST_STATUSES).optional(),
  kind: z.enum(SERVICE_REQUEST_KINDS).optional(),
  role: z.enum(["requester", "provider"]).default("requester"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type ServiceRequestMineQuerySchemaType = z.infer<typeof ServiceRequestMineQuerySchema>;

export const CreateServiceQuoteSchema = z
  .object({
    offeringId: z.coerce.number().int().positive().optional().nullable(),
    price: z.coerce.number().positive(),
    pricingBasis: z.enum(SERVICE_PRICING_BASES).default("PER_JOB"),
    currency: z.string().trim().min(3).max(8).default("IRR"),
    proposedWindowFrom: z.coerce.date(),
    proposedWindowTo: z.coerce.date(),
    includesOperator: formBoolean.optional(),
    message: z.string().trim().max(2000).optional().nullable().or(emptyToNull),
    specialtyJson: specialtyJsonField,
    inventoryId: z.coerce.number().int().positive().optional().nullable(),
    capacityId: z.coerce.number().int().positive().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const from = data.proposedWindowFrom;
    const to = data.proposedWindowTo;
    if (to.getTime() <= from.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["proposedWindowTo"],
        message: "پایان بازه پیشنهادی باید بعد از شروع باشد.",
      });
    }
    if (from.getTime() < startOfTehranTodayMs()) {
      ctx.addIssue({
        code: "custom",
        path: ["proposedWindowFrom"],
        message: "نمی‌توانید روز گذشته را برای پیشنهاد زمان انتخاب کنید.",
      });
    }
  });
export type CreateServiceQuoteSchemaType = z.infer<typeof CreateServiceQuoteSchema>;

export const UpdateServiceQuoteSchema = z
  .object({
    offeringId: z.coerce.number().int().positive().optional().nullable(),
    price: z.coerce.number().positive().optional(),
    pricingBasis: z.enum(SERVICE_PRICING_BASES).optional(),
    currency: z.string().trim().min(3).max(8).optional(),
    proposedWindowFrom: z.coerce.date().optional().nullable(),
    proposedWindowTo: z.coerce.date().optional().nullable(),
    includesOperator: formBoolean.optional(),
    message: z.string().trim().max(2000).optional().nullable().or(emptyToNull),
    specialtyJson: specialtyJsonField.optional(),
  })
  .superRefine((data, ctx) => {
    const from = data.proposedWindowFrom;
    const to = data.proposedWindowTo;
    if (from === null || to === null) {
      ctx.addIssue({
        code: "custom",
        path: ["proposedWindowTo"],
        message: "زمان پیشنهادی الزامی است و قابل حذف نیست.",
      });
      return;
    }
    if ((from == null) !== (to == null)) {
      ctx.addIssue({
        code: "custom",
        path: ["proposedWindowTo"],
        message: "شروع و پایان بازه پیشنهادی باید با هم ارسال شوند.",
      });
      return;
    }
    if (from != null && to != null && to.getTime() <= from.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["proposedWindowTo"],
        message: "پایان بازه پیشنهادی باید بعد از شروع باشد.",
      });
    }
  });
export type UpdateServiceQuoteSchemaType = z.infer<typeof UpdateServiceQuoteSchema>;

export const PatchServiceRequestStatusSchema = z.object({
  status: z.enum(["IN_PROGRESS", "COMPLETED", "CANCELLED"] as const),
  note: z.string().trim().max(1000).optional().nullable(),
  cancelReason: z.string().trim().max(1000).optional().nullable(),
});
export type PatchServiceRequestStatusSchemaType = z.infer<typeof PatchServiceRequestStatusSchema>;

export const AdminServiceRequestQuerySchema = PaginationQuerySchema.extend({
  category: z.enum(SERVICE_CATEGORIES).optional(),
  status: z.enum(SERVICE_REQUEST_STATUSES).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
});
export type AdminServiceRequestQuerySchemaType = z.infer<typeof AdminServiceRequestQuerySchema>;

export const AdminReviewServiceRequestSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().max(1000).optional().nullable(),
});
export type AdminReviewServiceRequestSchemaType = z.infer<typeof AdminReviewServiceRequestSchema>;

export const AdminServiceProfileQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(STATUSES).optional(),
});
export type AdminServiceProfileQuerySchemaType = z.infer<typeof AdminServiceProfileQuerySchema>;

export const AdminServiceProfileStatusSchema = z
  .object({
    status: z.enum(STATUSES),
    reason: z.string().trim().max(2000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "INACTIVE") {
      const reason = data.reason?.trim() ?? "";
      if (reason.length < 10) {
        ctx.addIssue({
          code: "custom",
          path: ["reason"],
          message: "دلیل غیرفعال‌سازی الزامی است (حداقل ۱۰ نویسه).",
        });
      }
    }
  });
export type AdminServiceProfileStatusSchemaType = z.infer<typeof AdminServiceProfileStatusSchema>;

/** Soft-delete a service provider profile so the owner can re-apply from scratch. */
export const AdminSoftDeleteServiceProfileSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "دلیل حذف الزامی است (حداقل ۱۰ نویسه).")
    .max(2000),
});
export type AdminSoftDeleteServiceProfileSchemaType = z.infer<
  typeof AdminSoftDeleteServiceProfileSchema
>;

export const QuoteIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  quoteId: z.coerce.number().int().positive(),
});
