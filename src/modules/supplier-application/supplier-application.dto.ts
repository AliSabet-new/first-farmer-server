import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";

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
}, z.array(z.string().trim().min(1).max(100)).max(20).default([]));

const applicationFields = {
  description: z.string().trim().max(5000).nullish(),
  contactPhone: iranPhoneSchema,
  provinceId: positiveInt("انتخاب استان الزامی است"),
  cityId: positiveInt("انتخاب شهر الزامی است"),
  capacityNotes: z.string().trim().max(2000).nullish(),
  coverageNotes: z.string().trim().max(2000).nullish(),
  interestTags: jsonStringArray,
};

export const CreateSupplierApplicationSchema = z.object(applicationFields);
export type CreateSupplierApplicationSchemaType = z.infer<typeof CreateSupplierApplicationSchema>;

export const UpdateSupplierApplicationSchema = z.object(applicationFields).partial();
export type UpdateSupplierApplicationSchemaType = z.infer<typeof UpdateSupplierApplicationSchema>;
