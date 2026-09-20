import { z } from "zod";

import { SERVICE_APPLICATION_STATUSES } from "@/config/schema/enums";
import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { formBoolean } from "@/common/utils/form-boolean";
import { iranPhoneSchema } from "@/common/utils/phone";
import {
  coerceKindPayloadRaw,
  ServiceKindPayloadSchema,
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

const optionalSocialLink = z.string().trim().max(512).optional().nullable().or(emptyToNull);

const kindPayloadField = z.preprocess((value) => coerceKindPayloadRaw(value), z.unknown());

const optionalCityId = z.preprocess((value) => {
  if (value === "" || value === null || value === undefined) return undefined;
  return value;
}, z.coerce.number().int().positive().optional());

function assertHomeLocationRequired(
  data: {
    latitude?: number | null;
    longitude?: number | null;
  },
  ctx: z.RefinementCtx,
) {
  if (data.latitude == null || data.longitude == null) {
    ctx.addIssue({
      code: "custom",
      path: ["latitude"],
      message: "موقعیت روی نقشه الزامی است",
    });
  }
}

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

export const ServiceApplicationIntroSchema = z.object({
  displayName: z.string().trim().min(3, "نام نمایشی باید حداقل ۳ کاراکتر باشد").max(200),
  description: z
    .string()
    .trim()
    .min(10, "معرفی باید حداقل ۱۰ کاراکتر باشد")
    .max(4000),
  contactPhone: iranPhoneSchema,
  whatsappPhone: iranPhoneSchema.optional().nullable(),
  websiteUrl: optionalWebsiteLink,
  instagramUrl: optionalSocialLink,
  telegramUrl: optionalSocialLink,
  cityId: optionalCityId,
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional().nullable().default(""),
  logoPath: z.string().trim().min(1, "لوگو الزامی است").max(512),
  coverPath: z.string().trim().min(1).max(512).optional().nullable(),
  galleryPaths: z.array(z.string().trim().min(1).max(512)).max(12).default([]),
  videoPublicId: z.string().trim().uuid().optional(),
});

export const CreateServiceApplicationSchema = z.preprocess(
  stripOrphanGeo,
  ServiceApplicationIntroSchema.extend({
    kindPayload: kindPayloadField,
    termsAccepted: formBoolean.optional(),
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

    const parsed = ServiceKindPayloadSchema.safeParse(data.kindPayload);
    if (!parsed.success) {
      ctx.addIssue({
        code: "custom",
        path: ["kindPayload"],
        message: parsed.error.issues[0]?.message ?? "اطلاعات خدمات نامعتبر است.",
      });
      return;
    }

    assertHomeLocationRequired(
      { latitude: data.latitude, longitude: data.longitude },
      ctx,
    );
  }),
);
export type CreateServiceApplicationSchemaType = z.infer<typeof CreateServiceApplicationSchema>;

export const UpdateServiceApplicationSchema = z.preprocess(
  stripOrphanGeo,
  ServiceApplicationIntroSchema.partial()
    .extend({
      kindPayload: kindPayloadField.optional(),
      cityId: z.preprocess((value) => {
        if (value === "" || value === null) return null;
        if (value === undefined) return undefined;
        return value;
      }, z.union([z.coerce.number().int().positive(), z.null()]).optional()),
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

      if (data.kindPayload === undefined) return;
      const parsed = ServiceKindPayloadSchema.safeParse(data.kindPayload);
      if (!parsed.success) {
        ctx.addIssue({
          code: "custom",
          path: ["kindPayload"],
          message: parsed.error.issues[0]?.message ?? "اطلاعات خدمات نامعتبر است.",
        });
      }
    }),
);
export type UpdateServiceApplicationSchemaType = z.infer<typeof UpdateServiceApplicationSchema>;

export const SubmitServiceApplicationSchema = z.object({
  termsAccepted: formBoolean.refine((v) => v === true, "پذیرش قوانین الزامی است"),
});
export type SubmitServiceApplicationSchemaType = z.infer<typeof SubmitServiceApplicationSchema>;

export const ServiceApplicationIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const ServiceApplicationMineQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(SERVICE_APPLICATION_STATUSES).optional(),
});
export type ServiceApplicationMineQuerySchemaType = z.infer<typeof ServiceApplicationMineQuerySchema>;

export const AdminServiceApplicationListQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(SERVICE_APPLICATION_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
});
export type AdminServiceApplicationListQuerySchemaType = z.infer<
  typeof AdminServiceApplicationListQuerySchema
>;

export const AdminReviewServiceApplicationSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT", "CHANGES_REQUESTED"]),
    reason: z.string().trim().min(3).max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.action !== "APPROVE" && !data.reason) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: "دلیل رد یا درخواست اصلاح الزامی است." });
    }
  });
export type AdminReviewServiceApplicationSchemaType = z.infer<typeof AdminReviewServiceApplicationSchema>;

export const AdminProvisionServiceSchema = ServiceApplicationIntroSchema.extend({
  ownerPhone: iranPhoneSchema,
  ownerFirstName: z.string().trim().max(80).optional().nullable(),
  ownerLastName: z.string().trim().max(80).optional().nullable(),
  kindPayload: kindPayloadField,
  contactPhone: iranPhoneSchema.optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
}).superRefine((data, ctx) => {
  const parsed = ServiceKindPayloadSchema.safeParse(data.kindPayload);
  if (!parsed.success) {
    ctx.addIssue({
      code: "custom",
      path: ["kindPayload"],
      message: parsed.error.issues[0]?.message ?? "اطلاعات خدمات نامعتبر است.",
    });
    return;
  }
  assertHomeLocationRequired(
    { latitude: data.latitude, longitude: data.longitude },
    ctx,
  );
});
export type AdminProvisionServiceSchemaType = z.infer<typeof AdminProvisionServiceSchema>;

export const AdminServiceByPhoneQuerySchema = z.object({
  phone: iranPhoneSchema,
});
export type AdminServiceByPhoneQuerySchemaType = z.infer<typeof AdminServiceByPhoneQuerySchema>;
