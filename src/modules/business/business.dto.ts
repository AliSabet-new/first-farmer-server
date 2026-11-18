import { z } from "zod";

import {
  BUSINESS_APPLICATION_STATUSES,
  BUSINESS_CHILD_STATUSES,
  BUSINESS_KINDS,
  GOODS_BUSINESS_KINDS,
  LISTING_MODES,
} from "@/config/schema/enums";
import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { formBoolean } from "@/common/utils/form-boolean";
import { iranPhoneSchema } from "@/common/utils/phone";

import {
  coerceKindPayloadRaw,
  EquipmentKindPayloadSchema,
  InputsKindPayloadSchema,
  ProductKindPayloadSchema,
} from "@modules/business/business-kind.registry";

const emptyToNull = z.literal("").transform(() => null);

const optionalWebsiteLink = z
  .string()
  .trim()
  .max(512)
  .optional()
  .nullable()
  .or(emptyToNull)
  .refine(
    (value) => !value || /^https?:\/\//i.test(value) || /^[\w@./-]+\.[\w.-]+/i.test(value) || /^[\w.-]+$/i.test(value),
    "آدرس وب‌سایت نامعتبر است",
  );

/** Handles (@user), usernames, or full URLs — not strict URL validation. */
const optionalSocialLink = z.string().trim().max(512).optional().nullable().or(emptyToNull);

/** Accept object or JSON string (multipart FormData). */
const kindPayloadField = z.preprocess((value) => coerceKindPayloadRaw(value), z.unknown());

function validateKindPayload(kind: (typeof BUSINESS_KINDS)[number], kindPayload: unknown) {
  if (kind === "PRODUCT") return ProductKindPayloadSchema.safeParse(kindPayload);
  if (kind === "INPUTS") return InputsKindPayloadSchema.safeParse(kindPayload);
  return EquipmentKindPayloadSchema.safeParse(kindPayload);
}

const optionalCityId = z.preprocess((value) => {
  if (value === "" || value === null || value === undefined) return undefined;
  return value;
}, z.coerce.number().int().positive().optional());

function assertHomeCityRequired(
  data: { cityId?: number },
  ctx: z.RefinementCtx,
) {
  if (data.cityId == null) {
    ctx.addIssue({
      code: "custom",
      path: ["cityId"],
      message: "انتخاب شهر الزامی است",
    });
  }
}

export const BusinessApplicationIntroSchema = z.object({
  displayName: z.string().trim().min(3, "نام کسب‌وکار باید حداقل ۳ کاراکتر باشد").max(200),
  description: z.string().trim().max(4000).optional().nullable(),
  contactPhone: iranPhoneSchema,
  whatsappPhone: iranPhoneSchema.optional().nullable(),
  websiteUrl: optionalWebsiteLink,
  instagramUrl: optionalSocialLink,
  telegramUrl: optionalSocialLink,
  cityId: optionalCityId,
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional().nullable(),
  logoPath: z.string().trim().min(1, "لوگو الزامی است").max(512),
  coverPath: z.string().trim().min(1).max(512).optional().nullable(),
  galleryPaths: z.array(z.string().trim().min(1).max(512)).max(12).default([]),
  videoPublicId: z.string().trim().uuid().optional(),
});

/** Drop orphan latitude/longitude before validation (multipart often sends one without the other). */
const stripOrphanGeo = (input: unknown) => {
  if (!input || typeof input !== "object") return input;
  const data = { ...(input as Record<string, unknown>) };
  const hasLat = data.latitude != null && data.latitude !== "";
  const hasLng = data.longitude != null && data.longitude !== "";
  if (hasLat !== hasLng) {
    delete data.latitude;
    delete data.longitude;
  }
  return data;
};

export const CreateBusinessApplicationSchema = z.preprocess(
  stripOrphanGeo,
  BusinessApplicationIntroSchema.extend({
    kind: z.enum(BUSINESS_KINDS),
    kindPayload: kindPayloadField,
  }).superRefine((data, ctx) => {
    const hasLatitude = data.latitude != null;
    const hasLongitude = data.longitude != null;
    if (hasLatitude !== hasLongitude) {
      ctx.addIssue({
        code: "custom",
        path: ["latitude"],
        message: "عرض و طول جغرافیایی باید با هم ارسال شوند.",
      });
    }

    const parsed = validateKindPayload(data.kind, data.kindPayload);
    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        path: ["kindPayload"],
        message: parsed.error.issues[0]?.message ?? "اطلاعات فعالیت نامعتبر است.",
      });
    }

    assertHomeCityRequired(data, ctx);
  }),
);
export type CreateBusinessApplicationSchemaType = z.infer<typeof CreateBusinessApplicationSchema>;

export const UpdateBusinessApplicationSchema = z.preprocess(
  stripOrphanGeo,
  BusinessApplicationIntroSchema.partial()
    .extend({
      kind: z.enum(BUSINESS_KINDS).optional(),
      kindPayload: kindPayloadField.optional(),
      cityId: z.preprocess((value) => {
        if (value === "" || value === null) return null;
        if (value === undefined) return undefined;
        return value;
      }, z.union([z.coerce.number().int().positive(), z.null()]).optional()),
      /** Allow clearing intro media on admin/owner patch. */
      videoPublicId: z
        .string()
        .trim()
        .optional()
        .nullable()
        .refine(
          (value) => !value || z.string().uuid().safeParse(value).success,
          "شناسه ویدیو نامعتبر است",
        ),
      galleryPaths: z
        .preprocess((value) => {
          if (typeof value === "string") {
            const trimmed = value.trim();
            if (!trimmed) return [];
            try {
              return JSON.parse(trimmed) as unknown;
            } catch {
              return value;
            }
          }
          return value;
        }, z.array(z.string().trim().min(1).max(512)).max(12))
        .optional(),
    })
    .superRefine((data, ctx) => {
      const hasLatitude = data.latitude != null;
      const hasLongitude = data.longitude != null;
      if (hasLatitude !== hasLongitude) {
        ctx.addIssue({
          code: "custom",
          path: ["latitude"],
          message: "عرض و طول جغرافیایی باید با هم ارسال شوند.",
        });
      }

      if (data.logoPath !== undefined && (data.logoPath == null || !String(data.logoPath).trim())) {
        ctx.addIssue({
          code: "custom",
          path: ["logoPath"],
          message: "لوگو الزامی است",
        });
      }

      if (data.kindPayload === undefined || data.kind === undefined) return;
      const parsed = validateKindPayload(data.kind, data.kindPayload);
      if (!parsed.success) {
        ctx.addIssue({
          code: "custom",
          path: ["kindPayload"],
          message: parsed.error.issues[0]?.message ?? "اطلاعات فعالیت نامعتبر است.",
        });
      }
    }),
);
export type UpdateBusinessApplicationSchemaType = z.infer<typeof UpdateBusinessApplicationSchema>;

export const SubmitBusinessApplicationSchema = z.object({
  termsAccepted: formBoolean.refine((v) => v === true, "پذیرش قوانین الزامی است"),
});
export type SubmitBusinessApplicationSchemaType = z.infer<typeof SubmitBusinessApplicationSchema>;

export const BusinessApplicationIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const BusinessHubQuerySchema = z.object({
  businessId: z.coerce.number().int().positive().optional(),
});
export type BusinessHubQuerySchemaType = z.infer<typeof BusinessHubQuerySchema>;

export const BusinessMineQuerySchema = PaginationQuerySchema.extend({
  kind: z.enum(BUSINESS_KINDS).optional(),
  status: z.enum(BUSINESS_APPLICATION_STATUSES).optional(),
});
export type BusinessMineQuerySchemaType = z.infer<typeof BusinessMineQuerySchema>;

export const PublicSupplierQuerySchema = PaginationQuerySchema.extend({
  cityId: z.coerce.number().int().positive().optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
  role: z.string().trim().max(64).optional(),
  verifiedOnly: formBoolean.optional(),
  hasProductsOnly: formBoolean.optional(),
  sort: z.enum(["default", "newest", "rating", "products", "experience"]).optional(),
});
export type PublicSupplierQuerySchemaType = z.infer<typeof PublicSupplierQuerySchema>;

export const PublicSupplierSuggestQuerySchema = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(8).optional(),
});
export type PublicSupplierSuggestQuerySchemaType = z.infer<
  typeof PublicSupplierSuggestQuerySchema
>;

export const BusinessSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(220),
});

export const PatchMyBusinessSchema = z.object({
  contactPhone: iranPhoneSchema.optional(),
  whatsappPhone: iranPhoneSchema.optional().nullable(),
  websiteUrl: optionalWebsiteLink,
  instagramUrl: optionalSocialLink,
  telegramUrl: optionalSocialLink,
  cityId: z.coerce.number().int().positive().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"] as const).optional(),
  businessId: z.coerce.number().int().positive().optional(),
});
export type PatchMyBusinessSchemaType = z.infer<typeof PatchMyBusinessSchema>;

export const PatchBusinessChildSchema = z.object({
  status: z.enum(BUSINESS_CHILD_STATUSES).optional(),
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(4000).optional().nullable(),
  kindPayload: z.unknown().optional(),
  coverageProvinceIds: z.array(z.coerce.number().int().positive()).max(40).optional(),
  coverageNationwide: z.boolean().optional(),
  coverageExport: z.boolean().optional(),
  coverageNotes: z.string().trim().max(2000).optional().nullable(),
  cityId: z.coerce.number().int().positive().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional().nullable(),
  logoPath: z.string().trim().min(1).max(512).optional().nullable(),
  coverPath: z.string().trim().min(1).max(512).optional().nullable(),
  galleryPaths: z
    .preprocess(
      (value) => {
        if (typeof value === "string") {
          const trimmed = value.trim();
          if (!trimmed) return [];
          try {
            return JSON.parse(trimmed) as unknown;
          } catch {
            return value;
          }
        }
        return value;
      },
      z.array(z.string().trim().min(1).max(512)).max(12),
    )
    .optional(),
  videoPublicId: z
    .string()
    .trim()
    .optional()
    .nullable()
    .or(emptyToNull)
    .refine((value) => !value || z.string().uuid().safeParse(value).success, "شناسه ویدیو نامعتبر است"),
  businessId: z.coerce.number().int().positive().optional(),
});
export type PatchBusinessChildSchemaType = z.infer<typeof PatchBusinessChildSchema>;

/** POST-approval SERVICE profile patch — contacts live on service_profiles (not business shell). */
export const PatchServiceProfileSchema = PatchBusinessChildSchema.extend({
  contactPhone: iranPhoneSchema.optional().nullable().or(emptyToNull),
  whatsappPhone: iranPhoneSchema.optional().nullable().or(emptyToNull),
  websiteUrl: optionalWebsiteLink,
  instagramUrl: optionalSocialLink,
  telegramUrl: optionalSocialLink,
  coverageNationwide: z.boolean().optional(),
  presenceSharingEnabled: z.boolean().optional(),
  yearsOfExperience: z.coerce.number().int().min(0).max(80).optional().nullable(),
  specialtyPayload: z.record(z.string(), z.unknown()).optional(),
  cityId: z.coerce.number().int().positive().optional().nullable(),
});
export type PatchServiceProfileSchemaType = z.infer<typeof PatchServiceProfileSchema>;

export const AdminReviewApplicationSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT", "CHANGES_REQUESTED"]),
    reason: z.string().trim().min(3).max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action !== "APPROVE" && !data.reason) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: "دلیل رد یا درخواست اصلاح الزامی است." });
    }
  });
export type AdminReviewApplicationSchemaType = z.infer<typeof AdminReviewApplicationSchema>;

export const AdminApplicationListQuerySchema = PaginationQuerySchema.extend({
  kind: z.enum(BUSINESS_KINDS).optional(),
  status: z.enum(BUSINESS_APPLICATION_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
});
export type AdminApplicationListQuerySchemaType = z.infer<typeof AdminApplicationListQuerySchema>;

export const AdminProvisionBusinessSchema = BusinessApplicationIntroSchema.extend({
  ownerPhone: iranPhoneSchema,
  ownerFirstName: z.string().trim().max(80).optional().nullable(),
  ownerLastName: z.string().trim().max(80).optional().nullable(),
  kind: z.enum(BUSINESS_KINDS),
  kindPayload: kindPayloadField,
  contactPhone: iranPhoneSchema.optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
}).superRefine((data, ctx) => {
  const parsed = validateKindPayload(data.kind, data.kindPayload);
  if (!parsed.success) {
    ctx.addIssue({
      code: "custom",
      path: ["kindPayload"],
      message: parsed.error.issues[0]?.message ?? "اطلاعات فعالیت نامعتبر است.",
    });
  }
  assertHomeCityRequired(data, ctx);
});
export type AdminProvisionBusinessSchemaType = z.infer<typeof AdminProvisionBusinessSchema>;

/** Admin support line: any phone text, capped by the column length. */
const optionalSupportPhone = z.preprocess((value) => {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed.length ? trimmed : null;
}, z.string().max(20, "شماره پشتیبانی نباید بیشتر از ۲۰ نویسه باشد").nullable().optional());

/** Platform-owned supplier: no login phone and no public phone. */
export const AdminProvisionPlatformBusinessSchema = BusinessApplicationIntroSchema.omit({
  contactPhone: true,
}).extend({
  kind: z.enum(GOODS_BUSINESS_KINDS),
  kindPayload: kindPayloadField,
  listingMode: z.enum(LISTING_MODES).default("INQUIRY"),
  supportPhone: optionalSupportPhone,
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
}).superRefine((data, ctx) => {
  const parsed = validateKindPayload(data.kind, data.kindPayload);
  if (!parsed.success) {
    ctx.addIssue({
      code: "custom",
      path: ["kindPayload"],
      message: parsed.error.issues[0]?.message ?? "اطلاعات فعالیت نامعتبر است.",
    });
  }
  assertHomeCityRequired(data, ctx);
});
export type AdminProvisionPlatformBusinessSchemaType = z.infer<typeof AdminProvisionPlatformBusinessSchema>;

export const AdminClaimOwnerPhoneSchema = z.object({
  phone: iranPhoneSchema,
});
export type AdminClaimOwnerPhoneSchemaType = z.infer<typeof AdminClaimOwnerPhoneSchema>;

export const AdminVerifyOwnerClaimSchema = z.object({
  phone: iranPhoneSchema,
  otpCode: z.string().trim().min(1, "کد ارسال شده اجباری است"),
});
export type AdminVerifyOwnerClaimSchemaType = z.infer<typeof AdminVerifyOwnerClaimSchema>;

const optionalIranPhone = iranPhoneSchema.optional().nullable().or(emptyToNull);

const optionalStringList = (max: number) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return undefined;
      try {
        return JSON.parse(trimmed) as unknown;
      } catch {
        return value;
      }
    }
    return value;
  }, z.array(z.string().trim().min(1).max(80)).max(max).optional());

const optionalCoord = (min: number, max: number) =>
  z.preprocess((value) => {
    if (value === undefined) return undefined;
    if (value === "" || value === null) return null;
    const parsed = typeof value === "number" ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  }, z.number().min(min).max(max).nullable().optional());

/** Edit a platform-owned supplier. There is no owner account to open the normal manage page. */
export const AdminUpdatePlatformBusinessSchema = z.object({
  name: z.string().trim().min(3, "نام کسب‌وکار باید حداقل ۳ کاراکتر باشد").max(200).optional(),
  description: z.string().trim().max(4000).optional().nullable().or(emptyToNull),
  supportPhone: optionalSupportPhone,
  whatsappPhone: optionalIranPhone,
  websiteUrl: optionalWebsiteLink,
  instagramUrl: optionalSocialLink,
  telegramUrl: optionalSocialLink,
  cityId: optionalCityId,
  address: z.string().trim().max(500).optional().nullable().or(emptyToNull),
  latitude: optionalCoord(-90, 90),
  longitude: optionalCoord(-180, 180),
  logoPath: z.string().trim().max(512).optional().nullable().or(emptyToNull),
  coverPath: z.string().trim().max(512).optional().nullable().or(emptyToNull),
  galleryPaths: z.preprocess((value) => {
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return [];
      try {
        return JSON.parse(trimmed) as unknown;
      } catch {
        return value;
      }
    }
    return value;
  }, z.array(z.string().trim().min(1).max(512)).max(12, "حداکثر ۱۲ تصویر مجاز است").optional()),
  videoPublicId: z
    .string()
    .trim()
    .optional()
    .nullable()
    .or(emptyToNull)
    .refine((value) => !value || z.string().uuid().safeParse(value).success, "شناسه ویدیو نامعتبر است"),
  coverageProvinceIds: z.preprocess((value) => {
    if (value === undefined || value === null || value === "") return undefined;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return [];
      try {
        return JSON.parse(trimmed) as unknown;
      } catch {
        return value;
      }
    }
    return value;
  }, z.array(z.coerce.number().int().positive()).max(40).optional()),
  coverageNationwide: formBoolean.optional(),
  coverageExport: formBoolean.optional(),
  coverageNotes: z.string().trim().max(2000).optional().nullable().or(emptyToNull),
  yearsOfExperience: z.preprocess((value) => {
    if (value === undefined) return undefined;
    if (value === "" || value === null) return null;
    return value;
  }, z.coerce.number().int().min(0).max(80).nullable().optional()),
  roles: optionalStringList(8),
  activityCategories: optionalStringList(30),
  transactionTypes: optionalStringList(12),
  cooperationTypes: optionalStringList(12),
  paymentTerms: optionalStringList(12),
  interestTags: optionalStringList(30),
});
export type AdminUpdatePlatformBusinessSchemaType = z.infer<typeof AdminUpdatePlatformBusinessSchema>;

export const AdminBusinessByPhoneQuerySchema = z.object({
  phone: iranPhoneSchema,
  kind: z.enum(BUSINESS_KINDS),
});
export type AdminBusinessByPhoneQuerySchemaType = z.infer<typeof AdminBusinessByPhoneQuerySchema>;

export const AdminSuspendBusinessSchema = z
  .object({
    status: z.enum(["SUSPENDED", "ACTIVE"]),
    reason: z.string().trim().max(2000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "SUSPENDED") {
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
export type AdminSuspendBusinessSchemaType = z.infer<typeof AdminSuspendBusinessSchema>;

/** Remove a wrongly approved goods stack so the owner can re-apply / be reprovisioned under the correct kind. */
export const AdminRevokeBusinessKindSchema = z.object({
  kind: z.enum(["PRODUCT", "INPUTS", "EQUIPMENT"]),
  reason: z
    .string()
    .trim()
    .min(10, "دلیل لغو تأیید الزامی است (حداقل ۱۰ نویسه).")
    .max(2000),
});
export type AdminRevokeBusinessKindSchemaType = z.infer<typeof AdminRevokeBusinessKindSchema>;

/** Soft-delete a supplier business so the owner can re-apply from scratch. */
export const AdminSoftDeleteBusinessSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "دلیل حذف الزامی است (حداقل ۱۰ نویسه).")
    .max(2000),
});
export type AdminSoftDeleteBusinessSchemaType = z.infer<typeof AdminSoftDeleteBusinessSchema>;

export const AdminBusinessListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"] as const).optional(),
});
export type AdminBusinessListQuerySchemaType = z.infer<typeof AdminBusinessListQuerySchema>;

export const AdminSetListingModeSchema = z.object({
  listingMode: z.enum(LISTING_MODES),
});
export type AdminSetListingModeSchemaType = z.infer<typeof AdminSetListingModeSchema>;
