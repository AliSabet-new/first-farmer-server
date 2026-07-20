import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { formBoolean } from "@/common/utils/form-boolean";
import {
  DRONE_OPERATION_TYPES,
  EQUIPMENT_OFFERING_KINDS,
  EQUIPMENT_OFFERING_MODES,
  EQUIPMENT_OFFERING_STATUSES,
  EQUIPMENT_PRICING_BASES,
  EQUIPMENT_REQUEST_MODES,
  EQUIPMENT_REQUEST_VISIBILITIES,
} from "@/config/schema/enums";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

const jsonStringArray = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return trimmed
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return value;
}, z.array(z.string().trim().min(1).max(100)).max(30).default([]));

const modesSchema = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return ["SERVICE"];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [trimmed];
    } catch {
      return trimmed
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return value;
}, z.array(z.enum(EQUIPMENT_OFFERING_MODES)).min(1).max(2).default(["SERVICE"]));

const operationTypesSchema = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return trimmed
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return value;
}, z.array(z.enum(DRONE_OPERATION_TYPES)).max(10).default([]));

const retainedImagesSchema = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return value;
}, z.array(z.string().trim().min(1).max(512)).max(10).optional());

const latitudeSchema = z.coerce.number().min(-90).max(90);
const longitudeSchema = z.coerce.number().min(-180).max(180);

export const CreateEquipmentOfferingSchema = z
  .object({
    businessId: positiveInt("شناسه کسب‌وکار نامعتبر است").optional(),
    equipmentKind: z.enum(EQUIPMENT_OFFERING_KINDS),
    title: z.string().trim().min(3, "عنوان باید حداقل ۳ کاراکتر باشد").max(255),
    description: z.string().trim().max(5000).nullish(),
    modes: modesSchema,
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    provinceId: positiveInt("انتخاب استان الزامی است"),
    cityId: positiveInt("انتخاب شهر الزامی است"),
    serviceRadiusKm: z.coerce.number().positive().max(500).optional(),
    pricingBasis: z.enum(EQUIPMENT_PRICING_BASES).default("PER_HECTARE"),
    priceRate: z.coerce.number().positive("نرخ باید بیشتر از صفر باشد"),
    includesOperator: formBoolean.default(true),
    isAvailable: formBoolean.default(true),
    brand: z.string().trim().max(100).nullish(),
    model: z.string().trim().max(100).nullish(),
    manufactureYear: z.coerce.number().int().min(1950).max(2100).optional(),
    droneFlightHours: z.coerce.number().int().nonnegative().optional(),
    payloadKg: z.coerce.number().int().nonnegative().optional(),
    tankCapacityL: z.coerce.number().nonnegative().optional(),
    coverageHectaresPerHour: z.coerce.number().nonnegative().optional(),
    operationTypes: operationTypesSchema,
    certificationNotes: z.string().trim().max(2000).nullish(),
    operatingHours: z.coerce.number().int().nonnegative().optional(),
    horsepower: z.coerce.number().int().nonnegative().optional(),
    headerWidthM: z.coerce.number().nonnegative().optional(),
    supportedCrops: jsonStringArray,
    grainCapacityKg: z.coerce.number().int().nonnegative().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.equipmentKind === "DRONE" && !data.operationTypes.length) {
      ctx.addIssue({
        code: "custom",
        message: "حداقل یک نوع عملیات برای پهپاد الزامی است.",
        path: ["operationTypes"],
      });
    }
  });
export type CreateEquipmentOfferingSchemaType = z.infer<typeof CreateEquipmentOfferingSchema>;

export const UpdateEquipmentOfferingSchema = z
  .object({
    businessId: positiveInt("شناسه کسب‌وکار نامعتبر است").optional(),
    equipmentKind: z.enum(EQUIPMENT_OFFERING_KINDS).optional(),
    title: z.string().trim().min(3).max(255).optional(),
    description: z.string().trim().max(5000).nullish(),
    modes: modesSchema.optional(),
    latitude: latitudeSchema.optional(),
    longitude: longitudeSchema.optional(),
    provinceId: positiveInt("شناسه استان نامعتبر است").optional(),
    cityId: positiveInt("شناسه شهر نامعتبر است").optional(),
    serviceRadiusKm: z.coerce.number().positive().max(500).nullish(),
    pricingBasis: z.enum(EQUIPMENT_PRICING_BASES).optional(),
    priceRate: z.coerce.number().positive().optional(),
    includesOperator: formBoolean.optional(),
    isAvailable: formBoolean.optional(),
    status: z.enum(EQUIPMENT_OFFERING_STATUSES).optional(),
    brand: z.string().trim().max(100).nullish(),
    model: z.string().trim().max(100).nullish(),
    manufactureYear: z.coerce.number().int().min(1950).max(2100).optional(),
    droneFlightHours: z.coerce.number().int().nonnegative().optional(),
    payloadKg: z.coerce.number().int().nonnegative().optional(),
    tankCapacityL: z.coerce.number().nonnegative().optional(),
    coverageHectaresPerHour: z.coerce.number().nonnegative().optional(),
    operationTypes: operationTypesSchema.optional(),
    certificationNotes: z.string().trim().max(2000).nullish(),
    operatingHours: z.coerce.number().int().nonnegative().optional(),
    horsepower: z.coerce.number().int().nonnegative().optional(),
    headerWidthM: z.coerce.number().nonnegative().optional(),
    supportedCrops: jsonStringArray.optional(),
    grainCapacityKg: z.coerce.number().int().nonnegative().optional(),
    retainedImages: retainedImagesSchema,
  })
  .superRefine((data, ctx) => {
    const hasLat = data.latitude !== undefined;
    const hasLng = data.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        message: "عرض و طول جغرافیایی باید با هم ارسال شوند.",
        path: ["latitude"],
      });
    }
    if (data.equipmentKind === "DRONE" && data.operationTypes !== undefined && data.operationTypes.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "حداقل یک نوع عملیات برای پهپاد الزامی است.",
        path: ["operationTypes"],
      });
    }
  });
export type UpdateEquipmentOfferingSchemaType = z.infer<typeof UpdateEquipmentOfferingSchema>;

export const EquipmentOfferingIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const EquipmentFeedQuerySchema = PaginationQuerySchema.extend({
  equipmentKind: z.enum(EQUIPMENT_OFFERING_KINDS).optional(),
  mode: z.enum(EQUIPMENT_OFFERING_MODES).optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
  availableOnly: formBoolean.optional().default(true),
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
  radiusKm: z.coerce.number().positive().max(500).optional().default(50),
  search: z.string().trim().min(1).max(100).optional(),
  businessId: z.coerce.number().int().positive().optional(),
}).superRefine((data, ctx) => {
  const hasLat = data.latitude !== undefined;
  const hasLng = data.longitude !== undefined;
  if (hasLat !== hasLng) {
    ctx.addIssue({
      code: "custom",
      message: "عرض و طول جغرافیایی باید با هم ارسال شوند.",
      path: ["latitude"],
    });
  }
});
export type EquipmentFeedQuerySchemaType = z.infer<typeof EquipmentFeedQuerySchema>;

export const EquipmentMarkersQuerySchema = z
  .object({
    equipmentKind: z.enum(EQUIPMENT_OFFERING_KINDS).optional(),
    mode: z.enum(EQUIPMENT_OFFERING_MODES).optional(),
    latitude: latitudeSchema.optional(),
    longitude: longitudeSchema.optional(),
    limit: z.coerce.number().int().min(1).max(1000).default(1000),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.latitude !== undefined;
    const hasLng = data.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        message: "عرض و طول جغرافیایی باید با هم ارسال شوند.",
        path: ["latitude"],
      });
    }
  });
export type EquipmentMarkersQuerySchemaType = z.infer<typeof EquipmentMarkersQuerySchema>;

export const CreateEquipmentRequestSchema = z
  .object({
    equipmentKind: z.enum(EQUIPMENT_OFFERING_KINDS),
    visibility: z.enum(EQUIPMENT_REQUEST_VISIBILITIES).default("OPEN_BID"),
    mode: z.enum(EQUIPMENT_REQUEST_MODES).default("SERVICE"),
    targetBusinessId: z.coerce.number().int().positive().optional(),
    targetOfferingId: z.coerce.number().int().positive().optional(),
    title: z.string().trim().min(3).max(255),
    description: z.string().trim().min(10).max(5000),
    provinceId: positiveInt("انتخاب استان الزامی است"),
    cityId: positiveInt("انتخاب شهر الزامی است"),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    radiusKm: z.coerce.number().positive().max(500).optional().default(50),
    acreageHectares: z.coerce.number().positive().optional(),
    crop: z.string().trim().max(120).nullish(),
    operationType: z.enum(DRONE_OPERATION_TYPES).optional(),
    rentalDays: z.coerce.number().int().positive().max(365).optional(),
    requiresOperator: formBoolean.default(true),
    neededFrom: z.coerce.date().optional(),
    neededTo: z.coerce.date().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.visibility === "DIRECT" && !data.targetBusinessId && !data.targetOfferingId) {
      ctx.addIssue({
        code: "custom",
        message: "برای درخواست مستقیم، انتخاب تامین‌کننده یا ماشین الزامی است.",
        path: ["targetBusinessId"],
      });
    }
    if (data.mode === "RENTAL" && !data.rentalDays) {
      ctx.addIssue({
        code: "custom",
        message: "برای اجاره، تعداد روز الزامی است.",
        path: ["rentalDays"],
      });
    }
    if (data.equipmentKind === "DRONE" && data.mode === "SERVICE" && !data.operationType) {
      ctx.addIssue({
        code: "custom",
        message: "نوع عملیات پهپاد الزامی است.",
        path: ["operationType"],
      });
    }
  });
export type CreateEquipmentRequestSchemaType = z.infer<typeof CreateEquipmentRequestSchema>;

export const CreateEquipmentQuoteSchema = z.object({
  quotedPrice: z.coerce.number().positive("قیمت باید بیشتر از صفر باشد"),
  message: z.string().trim().max(500).nullish(),
  businessId: z.coerce.number().int().positive().optional(),
  offeringId: z.coerce.number().int().positive().optional(),
});
export type CreateEquipmentQuoteSchemaType = z.infer<typeof CreateEquipmentQuoteSchema>;

export const UpdateEquipmentOrderStatusSchema = z.object({
  status: z.enum(["CONFIRMED", "COMPLETED", "CANCELLED"]),
});
export type UpdateEquipmentOrderStatusSchemaType = z.infer<typeof UpdateEquipmentOrderStatusSchema>;

export const EquipmentOrderIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const EquipmentRequestIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const EquipmentQuoteIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
