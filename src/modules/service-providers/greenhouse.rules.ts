import { z } from "zod";

import {
  GREENHOUSE_CAPACITY_INTENTS,
  GREENHOUSE_CLIMATE_CONTROLS,
  GREENHOUSE_FACILITY_TYPES,
  GREENHOUSE_GROWING_SYSTEMS,
  GREENHOUSE_LISTING_STATUSES,
  GREENHOUSE_NURSERY_UNITS,
  GREENHOUSE_PLANT_KINDS,
  GREENHOUSE_POOL_STATUSES,
  GREENHOUSE_REQUEST_INTENTS,
  GREENHOUSE_STAGES,
  GREENHOUSE_SUBSTRATES,
  GREENHOUSE_SUPPLY_MODES,
  GREENHOUSE_VISIBILITIES,
  type GreenhouseRequestIntent,
} from "@/config/schema/enums";

const WEIGHT_UNITS = new Set(["KG", "TON", "BUNCH"]);
const SEED_UNITS = new Set(["BAG", "PACKET", "SEED", "KG", "SACK"]);
const PRODUCE_SALE =
  /آماده\s*فروش|کیلویی|برداشت\s*شده|\d+\s*تن|ه\s*تن/;

export const GREENHOUSE_PRODUCT_MARKET_MESSAGE =
  "فروش محصول نهایی گلخانه‌ای در بازار محصولات ثبت می‌شود، نه در خدمات گلخانه.";

const stringList = z.array(z.string().trim().min(1).max(80)).max(30);

export const GreenhouseSpecialtySchema = z
  .object({
    schemaId: z.literal("greenhouse_v1").optional(),
    facilityTypes: z.array(z.enum(GREENHOUSE_FACILITY_TYPES)).min(1, "حداقل یک نوع سازه انتخاب کنید"),
    coveredAreaM2: z.coerce.number().positive("مساحت پوشش باید بیشتر از صفر باشد").max(5_000_000),
    growingSystems: z.array(z.enum(GREENHOUSE_GROWING_SYSTEMS)).min(1, "حداقل یک سیستم کشت انتخاب کنید"),
    climateControl: z.enum(GREENHOUSE_CLIMATE_CONTROLS),
    primaryCrops: stringList.min(1, "حداقل یک گونه برای تولید نشا وارد کنید"),
    offersNurseryStock: z.boolean(),
    offersProductionCapacity: z.boolean(),
    offersSpaceRental: z.boolean(),
    pickupAvailable: z.boolean(),
    deliveryAvailable: z.boolean(),
    defaultSubstrate: z.enum(GREENHOUSE_SUBSTRATES).optional().nullable(),
    orderNotes: z.string().trim().max(500).optional().nullable(),
    contactHours: z.string().trim().max(120).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (!data.offersNurseryStock && !data.offersProductionCapacity && !data.offersSpaceRental) {
      ctx.addIssue({
        code: "custom",
        path: ["offersNurseryStock"],
        message: "حداقل یکی از نشا، ظرفیت تولید یا اجاره فضا را فعال کنید.",
      });
    }
  });

export function readGreenhouseSpecialty(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const nested = record.GREENHOUSE;
  if (nested && typeof nested === "object" && !Array.isArray(nested)) {
    return nested as Record<string, unknown>;
  }
  if (
    record.schemaId === "greenhouse_v1" ||
    record.facilityTypes != null ||
    record.coveredAreaM2 != null
  ) {
    return record;
  }
  return null;
}

export function greenhouseSpecialtyIssues(raw: unknown): string[] {
  const specialty = readGreenhouseSpecialty(raw);
  const parsed = GreenhouseSpecialtySchema.safeParse(specialty ?? {});
  if (parsed.success) return [];
  return parsed.error.issues.map((issue) => issue.message);
}

/** P0 comparable quote fields (stored in quote specialtyJson). */
export const GreenhouseQuoteSpecialtySchema = z.object({
  priceUnit: z.enum(["PER_SEEDLING", "PER_TRAY", "PER_ORDER"]).optional().nullable(),
  priceType: z.enum(["FIXED", "NEGOTIABLE", "INQUIRY"]).optional().nullable(),
  paymentTerms: z
    .enum(["CASH", "CHECK", "MIXED", "STAGED", "NEGOTIABLE"])
    .optional()
    .nullable(),
  paymentNote: z.string().trim().max(200).optional().nullable(),
  deliveryFrom: z.coerce.date().optional().nullable(),
  deliveryTo: z.coerce.date().optional().nullable(),
  shippingAvailable: z.boolean().optional().nullable(),
  shippingNote: z.string().trim().max(200).optional().nullable(),
  minOrderQty: z.coerce.number().positive().max(1_000_000).optional().nullable(),
  minOrderUnit: z.string().trim().max(16).optional().nullable(),
  validUntil: z.coerce.date().optional().nullable(),
  quantity: z.coerce.number().positive().optional().nullable(),
  crop: z.string().trim().max(120).optional().nullable(),
  variety: z.string().trim().max(120).optional().nullable(),
  inventoryId: z.coerce.number().int().positive().optional().nullable(),
  capacityId: z.coerce.number().int().positive().optional().nullable(),
});

export function parseGreenhouseQuoteSpecialty(raw: unknown): Record<string, unknown> {
  const base =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const parsed = GreenhouseQuoteSpecialtySchema.safeParse(base);
  if (!parsed.success) return base;
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(parsed.data)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

const nurseryUnit = z.enum(GREENHOUSE_NURSERY_UNITS);

export const GreenhouseInventoryWriteSchema = z
  .object({
    crop: z.string().trim().min(1).max(120),
    variety: z.string().trim().max(120).optional().nullable(),
    plantKind: z.enum(GREENHOUSE_PLANT_KINDS),
    supplyMode: z.enum(GREENHOUSE_SUPPLY_MODES).default("STOCK"),
    stage: z.enum(GREENHOUSE_STAGES),
    unit: nurseryUnit,
    cellsPerTray: z.coerce.number().int().positive().max(1000).optional().nullable(),
    containerLabel: z.string().trim().max(80).optional().nullable(),
    minOrderQty: z.coerce.number().positive().max(1_000_000).optional().nullable(),
    substrate: z.enum(GREENHOUSE_SUBSTRATES).optional().nullable(),
    quantity: z.coerce.number().min(0),
    readyFrom: z.coerce.date().optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
    priceAmount: z.coerce.number().positive().optional().nullable(),
    visibility: z.enum(GREENHOUSE_VISIBILITIES).default("PUBLIC"),
    listingStatus: z.enum(GREENHOUSE_LISTING_STATUSES).default("ACTIVE"),
  })
  .superRefine((data, ctx) => {
    if (data.unit !== "TRAY" && data.cellsPerTray != null) {
      ctx.addIssue({
        code: "custom",
        path: ["cellsPerTray"],
        message: "تعداد حجره فقط برای سینی است.",
      });
    }
    if (WEIGHT_UNITS.has(data.unit)) {
      ctx.addIssue({ code: "custom", path: ["unit"], message: GREENHOUSE_PRODUCT_MARKET_MESSAGE });
    }
  });

export const GreenhouseCapacityWriteSchema = z
  .object({
    intent: z.enum(GREENHOUSE_CAPACITY_INTENTS),
    crop: z.string().trim().max(120).optional().nullable(),
    variety: z.string().trim().max(120).optional().nullable(),
    unit: z.string().trim().min(1).max(16),
    totalAmount: z.coerce.number().positive(),
    windowFrom: z.coerce.date().optional().nullable(),
    windowTo: z.coerce.date().optional().nullable(),
    notes: z.string().trim().max(2000).optional().nullable(),
    visibility: z.enum(GREENHOUSE_VISIBILITIES).default("PUBLIC"),
    status: z.enum(GREENHOUSE_POOL_STATUSES).default("OPEN"),
  })
  .superRefine((data, ctx) => {
    if (data.intent === "RESERVE_CAPACITY") {
      if (!nurseryUnit.safeParse(data.unit).success) {
        ctx.addIssue({
          code: "custom",
          path: ["unit"],
          message: "واحد ظرفیت تولید نشا فقط سینی، بوته یا گلدان است.",
        });
      }
      if (!data.crop?.trim()) {
        ctx.addIssue({
          code: "custom",
          path: ["crop"],
          message: "گونه برای ظرفیت تولید الزامی است.",
        });
      }
    }
    if (data.intent === "RENT_SPACE" && data.unit !== "M2") {
      ctx.addIssue({
        code: "custom",
        path: ["unit"],
        message: "اجاره فضا فقط با متر مربع ثبت می‌شود.",
      });
    }
    if (data.intent === "RENT_SPACE" && (!data.windowFrom || !data.windowTo)) {
      ctx.addIssue({
        code: "custom",
        path: ["windowFrom"],
        message: "بازه زمانی اجاره فضا الزامی است.",
      });
    }
    if (WEIGHT_UNITS.has(data.unit.toUpperCase())) {
      ctx.addIssue({ code: "custom", path: ["unit"], message: GREENHOUSE_PRODUCT_MARKET_MESSAGE });
    }
    if (data.windowFrom && data.windowTo && data.windowTo.getTime() <= data.windowFrom.getTime()) {
      ctx.addIssue({
        code: "custom",
        path: ["windowTo"],
        message: "پایان بازه باید بعد از شروع باشد.",
      });
    }
  });

export type GreenhouseRequestBody = {
  intent: GreenhouseRequestIntent;
  crop?: string | null;
  variety?: string | null;
  plantKind?: string | null;
  quantity?: number | null;
  unit?: string | null;
  supplyMode?: string | null;
  orderMode?: string | null;
  fulfillment?: "PICKUP" | "DELIVERY" | null;
  windowFrom?: Date | null;
  windowTo?: Date | null;
  targetInventoryId?: number | null;
  targetCapacityId?: number | null;
  description?: string | null;
  cityId?: number | null;
  hasTarget: boolean;
};

export function greenhouseRequestIssues(body: GreenhouseRequestBody): string[] {
  const issues: string[] = [];
  const intentParsed = z.enum(GREENHOUSE_REQUEST_INTENTS).safeParse(body.intent);
  if (!intentParsed.success) {
    issues.push("نوع درخواست گلخانه معتبر نیست.");
    return issues;
  }
  const intent = intentParsed.data;
  const unit = (body.unit ?? "").toUpperCase();
  const seedDelivery = body.supplyMode === "SEED_TO_SEEDLING" && intent === "BUY_INVENTORY";
  if (WEIGHT_UNITS.has(unit) && !(seedDelivery && unit === "KG")) {
    issues.push(GREENHOUSE_PRODUCT_MARKET_MESSAGE);
  }

  if (intent === "CUSTOM") {
    if (body.targetInventoryId != null || body.targetCapacityId != null) {
      issues.push("درخواست آزاد موجودی یا ظرفیت را رزرو نمی‌کند.");
    }
    const text = body.description ?? "";
    if (PRODUCE_SALE.test(text)) issues.push(GREENHOUSE_PRODUCT_MARKET_MESSAGE);
    return issues;
  }

  if (!body.hasTarget && (body.cityId == null || body.cityId <= 0)) {
    issues.push("شهر برای درخواست عمومی خدمات گلخانه الزامی است.");
  }
  if (intent !== "RENT_SPACE" && !body.crop?.trim()) {
    issues.push("گونه گیاه الزامی است.");
  }
  if (body.quantity == null || !(body.quantity > 0)) {
    issues.push(seedDelivery ? "مقدار بذر باید بیشتر از صفر باشد." : "تعداد باید بیشتر از صفر باشد.");
  }
  if (intent === "RENT_SPACE" && unit !== "M2") {
    issues.push("اجاره فضا فقط با متر مربع است.");
  }
  if (seedDelivery && !SEED_UNITS.has(unit)) {
    issues.push("واحد بذر فقط کیسه، پاکت، دانه، کیلو یا گونی است.");
  }
  const productionOrder = intent === "BUY_INVENTORY" && body.orderMode !== "STOCK";
  if (productionOrder && (!body.windowFrom || !body.windowTo)) {
    issues.push("تاریخ تحویل را انتخاب کنید.");
  }
  if (!seedDelivery && intent !== "RENT_SPACE" && unit && !nurseryUnit.safeParse(unit).success) {
    issues.push("واحد نشا فقط سینی، بوته یا گلدان است.");
  }
  if (intent === "RESERVE_CAPACITY" || intent === "RENT_SPACE") {
    if (!body.windowFrom || !body.windowTo) issues.push("بازه زمانی الزامی است.");
    else if (body.windowTo.getTime() <= body.windowFrom.getTime()) {
      issues.push("پایان بازه باید بعد از شروع باشد.");
    }
  }
  if (intent === "BUY_INVENTORY" && body.targetCapacityId != null) {
    issues.push("درخواست نشا به ظرفیت وصل نمی‌شود.");
  }
  if (intent !== "BUY_INVENTORY" && body.targetInventoryId != null) {
    issues.push("این نوع درخواست به موجودی نشا وصل نمی‌شود.");
  }
  if (intent === "RENT_SPACE" && body.targetInventoryId != null) {
    issues.push("اجاره فضا به موجودی نشا وصل نمی‌شود.");
  }
  return issues;
}

export function greenhouseProfileOffersIntent(
  specialtyPayload: unknown,
  intent: string,
): boolean {
  const specialty = readGreenhouseSpecialty(specialtyPayload);
  if (!specialty) return true;
  const nursery = specialty.offersNurseryStock === true;
  const capacity = specialty.offersProductionCapacity === true;
  const space = specialty.offersSpaceRental === true;
  if (!nursery && !capacity && !space) return true;
  if (intent === "BUY_INVENTORY") return nursery;
  if (intent === "RESERVE_CAPACITY") return capacity;
  if (intent === "RENT_SPACE") return space;
  if (intent === "CUSTOM") return nursery || capacity || space;
  return true;
}

export function rangesOverlap(
  aFrom: Date | null,
  aTo: Date | null,
  bFrom: Date | null,
  bTo: Date | null,
): boolean {
  const start = (value: Date | null) => value?.getTime() ?? Number.NEGATIVE_INFINITY;
  const end = (value: Date | null) => value?.getTime() ?? Number.POSITIVE_INFINITY;
  return start(aFrom) < end(bTo) && start(bFrom) < end(aTo);
}
