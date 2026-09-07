import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { formBoolean } from "@/common/utils/form-boolean";
import {
  SERVICE_CATEGORIES,
  SERVICE_MODES,
  SERVICE_PRESENCE_STATUSES,
  SERVICE_PRICING_BASES,
  SERVICE_QUOTE_STATUSES,
  SERVICE_REQUEST_STATUSES,
  SERVICE_VISIBILITIES,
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

const modesField = z.preprocess((value) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return ["SERVICE"];
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return value;
  }
}, z.array(z.enum(SERVICE_MODES)).min(1).max(2).default(["SERVICE"]));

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
});
export type PublicServiceProviderQuerySchemaType = z.infer<typeof PublicServiceProviderQuerySchema>;

/* ─── Offerings ──────────────────────────────────────────────────────────── */

export const CreateServiceOfferingSchema = z.object({
  category: z.enum(SERVICE_CATEGORIES),
  title: z.string().trim().min(3).max(255),
  description: z.string().trim().max(4000).optional().nullable().or(emptyToNull),
  modes: modesField,
  status: z.enum(STATUSES).optional(),
  isAvailable: formBoolean.optional(),
  includesOperator: formBoolean.optional(),
  pricingBasis: z.enum(SERVICE_PRICING_BASES).default("PER_HECTARE"),
  priceRate: z.coerce.number().positive().optional().nullable(),
  priceNegotiable: formBoolean.optional(),
  currency: z.string().trim().min(3).max(8).default("IRR"),
  cityId: z.coerce.number().int().positive().optional().nullable(),
  baseLatitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  baseLongitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  baseAddress: z.string().trim().max(500).optional().nullable().or(emptyToNull),
  serviceRadiusKm: z.coerce.number().int().min(1).max(500).optional().nullable(),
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

/* ─── Presence ───────────────────────────────────────────────────────────── */

export const UpsertServicePresenceSchema = z
  .object({
    offeringId: z.coerce.number().int().positive(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    accuracyM: z.coerce.number().min(0).max(5000).optional().nullable(),
    heading: z.coerce.number().min(0).max(360).optional().nullable(),
    speedKmh: z.coerce.number().min(0).max(300).optional().nullable(),
    status: z.enum(SERVICE_PRESENCE_STATUSES).default("AVAILABLE"),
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
  offeringId: z.coerce.number().int().positive(),
  status: z.enum(SERVICE_PRESENCE_STATUSES),
});
export type PatchPresenceStatusSchemaType = z.infer<typeof PatchPresenceStatusSchema>;

export const PatchPresenceSharingSchema = z.object({
  presenceSharingEnabled: formBoolean,
});
export type PatchPresenceSharingSchemaType = z.infer<typeof PatchPresenceSharingSchema>;

/* ─── Requests / quotes ──────────────────────────────────────────────────── */

export const CreateServiceRequestSchema = z
  .object({
    category: z.enum(SERVICE_CATEGORIES),
    visibility: z.enum(SERVICE_VISIBILITIES).default("OPEN"),
    targetBusinessId: z.coerce.number().int().positive().optional().nullable(),
    targetOfferingId: z.coerce.number().int().positive().optional().nullable(),
    title: z.string().trim().min(3).max(255),
    description: z.string().trim().max(4000).optional().nullable().or(emptyToNull),
    cityId: z.coerce.number().int().positive().optional().nullable(),
    jobLatitude: z.coerce.number().min(-90).max(90).optional().nullable(),
    jobLongitude: z.coerce.number().min(-180).max(180).optional().nullable(),
    jobAddress: z.string().trim().max(500).optional().nullable().or(emptyToNull),
    windowFrom: z.coerce.date().optional().nullable(),
    windowTo: z.coerce.date().optional().nullable(),
    areaHectare: z.coerce.number().positive().optional().nullable(),
    estimatedDurationHours: z.coerce.number().positive().optional().nullable(),
    preferredPricingBasis: z.enum(SERVICE_PRICING_BASES).optional().nullable(),
    budgetAmount: z.coerce.number().positive().optional().nullable(),
    specialtyJson: specialtyJsonField,
    deadlineAt: z.coerce.date().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.visibility === "DIRECT" && !data.targetBusinessId && !data.targetOfferingId) {
      ctx.addIssue({
        code: "custom",
        path: ["targetOfferingId"],
        message: "برای درخواست مستقیم، ارائه‌دهنده یا خدمت هدف الزامی است.",
      });
    }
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
  });
export type CreateServiceRequestSchemaType = z.infer<typeof CreateServiceRequestSchema>;

export const ServiceRequestMineQuerySchema = PaginationQuerySchema.extend({
  category: z.enum(SERVICE_CATEGORIES).optional(),
  status: z.enum(SERVICE_REQUEST_STATUSES).optional(),
  role: z.enum(["requester", "provider"]).default("requester"),
});
export type ServiceRequestMineQuerySchemaType = z.infer<typeof ServiceRequestMineQuerySchema>;

export const CreateServiceQuoteSchema = z.object({
  offeringId: z.coerce.number().int().positive().optional().nullable(),
  price: z.coerce.number().positive(),
  pricingBasis: z.enum(SERVICE_PRICING_BASES).default("PER_JOB"),
  currency: z.string().trim().min(3).max(8).default("IRR"),
  proposedWindowFrom: z.coerce.date().optional().nullable(),
  proposedWindowTo: z.coerce.date().optional().nullable(),
  includesOperator: formBoolean.optional(),
  message: z.string().trim().max(2000).optional().nullable().or(emptyToNull),
  specialtyJson: specialtyJsonField,
});
export type CreateServiceQuoteSchemaType = z.infer<typeof CreateServiceQuoteSchema>;

export const UpdateServiceQuoteSchema = CreateServiceQuoteSchema.partial();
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

export const QuoteIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  quoteId: z.coerce.number().int().positive(),
});
