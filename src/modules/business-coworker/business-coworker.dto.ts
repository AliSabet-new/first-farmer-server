import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";

export const BusinessCoworkerBusinessIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
export type BusinessCoworkerBusinessIdParamSchemaType = z.infer<typeof BusinessCoworkerBusinessIdParamSchema>;

export const BusinessCoworkerIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  coworkerId: z.coerce.number().int().positive(),
});
export type BusinessCoworkerIdParamSchemaType = z.infer<typeof BusinessCoworkerIdParamSchema>;

export const CreateBusinessCoworkerSchema = z.object({
  name: z.string().trim().min(2, "نام الزامی است").max(200),
  phone: iranPhoneSchema.optional(),
  specialty: z.string().trim().max(500).optional(),
  description: z.string().trim().max(2000).optional(),
  displayOrder: z.coerce.number().int().min(0).max(100).optional(),
});
export type CreateBusinessCoworkerSchemaType = z.infer<typeof CreateBusinessCoworkerSchema>;

export const UpdateBusinessCoworkerSchema = CreateBusinessCoworkerSchema.partial().extend({
  clearAvatar: z.preprocess((value) => {
    if (value === true || value === "true" || value === "1" || value === 1) return true;
    return false;
  }, z.boolean().optional()),
});
export type UpdateBusinessCoworkerSchemaType = z.infer<typeof UpdateBusinessCoworkerSchema>;
