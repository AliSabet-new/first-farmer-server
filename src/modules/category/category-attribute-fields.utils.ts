import { z } from "zod";

import { createErrorWithMessage, Errors } from "@/common";

export const CATEGORY_ATTRIBUTE_FIELD_TYPES = ["text", "number", "select", "boolean"] as const;

export const CategoryAttributeFieldSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9_]*$/, "کلید فیلد باید با حروف کوچک انگلیسی شروع شود."),
  label: z.string().trim().min(1).max(100),
  type: z.enum(CATEGORY_ATTRIBUTE_FIELD_TYPES),
  required: z.boolean().optional().default(false),
  placeholder: z.string().trim().max(200).optional().nullable(),
  unit: z.string().trim().max(32).optional().nullable(),
  options: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
  sortOrder: z.coerce.number().int().min(0).optional().default(0),
});

export const CategoryAttributeFieldsSchema = z.array(CategoryAttributeFieldSchema).max(30);

export type CategoryAttributeField = z.infer<typeof CategoryAttributeFieldSchema>;

const parseJsonValue = (value: unknown) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    try {
      return JSON.parse(trimmed);
    } catch {
      return undefined;
    }
  }
  return value;
};

export const categoryAttributeFieldsInput = z.preprocess(
  parseJsonValue,
  CategoryAttributeFieldsSchema.optional().nullable(),
);

export const listingAttributesInput = z.preprocess(
  parseJsonValue,
  z.record(z.string(), z.unknown()).nullish(),
);

export function normalizeCategoryAttributeFields(
  value: unknown,
): CategoryAttributeField[] | null {
  if (value == null) return null;
  const parsed = CategoryAttributeFieldsSchema.safeParse(value);
  if (!parsed.success) {
    throw createErrorWithMessage(Errors.BadRequest, "تعریف فیلدهای دسته‌بندی نامعتبر است.");
  }

  const keys = new Set<string>();
  for (const field of parsed.data) {
    if (keys.has(field.key)) {
      throw createErrorWithMessage(Errors.BadRequest, `کلید فیلد «${field.key}» تکراری است.`);
    }
    keys.add(field.key);
    if (field.type === "select" && (!field.options || field.options.length === 0)) {
      throw createErrorWithMessage(Errors.BadRequest, `فیلد «${field.label}» از نوع انتخابی باید گزینه داشته باشد.`);
    }
  }

  return parsed.data
    .slice()
    .sort((left, right) => (left.sortOrder ?? 0) - (right.sortOrder ?? 0));
}

function coerceAttributeValue(field: CategoryAttributeField, raw: unknown) {
  if (raw == null || raw === "") return undefined;

  if (field.type === "boolean") {
    if (typeof raw === "boolean") return raw;
    const normalized = String(raw).trim().toLowerCase();
    if (["true", "1", "yes", "بله"].includes(normalized)) return true;
    if (["false", "0", "no", "خیر"].includes(normalized)) return false;
    throw createErrorWithMessage(Errors.BadRequest, `مقدار فیلد «${field.label}» نامعتبر است.`);
  }

  if (field.type === "number") {
    const numeric = typeof raw === "number" ? raw : Number(String(raw).replace(/[^\d.-]/g, ""));
    if (!Number.isFinite(numeric)) {
      throw createErrorWithMessage(Errors.BadRequest, `مقدار فیلد «${field.label}» باید عدد باشد.`);
    }
    return numeric;
  }

  const text = String(raw).trim();
  if (!text) return undefined;

  if (field.type === "select") {
    const options = field.options ?? [];
    if (!options.includes(text)) {
      throw createErrorWithMessage(Errors.BadRequest, `گزینه انتخاب‌شده برای «${field.label}» معتبر نیست.`);
    }
  }

  return text;
}

export function sanitizeListingAttributes(
  fields: CategoryAttributeField[] | null | undefined,
  raw: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  // No schema on category (or parents) → drop attrs instead of failing (client must be DB-driven).
  if (!fields?.length) {
    return null;
  }

  const source = raw ?? {};
  const result: Record<string, unknown> = {};

  for (const field of fields) {
    const coerced = coerceAttributeValue(field, source[field.key]);
    if (coerced === undefined) {
      if (field.required) {
        throw createErrorWithMessage(Errors.BadRequest, `فیلد «${field.label}» الزامی است.`);
      }
      continue;
    }
    result[field.key] = coerced;
  }

  return Object.keys(result).length > 0 ? result : null;
}
