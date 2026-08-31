import { z } from "zod";

import { formBoolean } from "@/common/utils/form-boolean";
import { iranPhoneSchema } from "@/common/utils/phone";

export const BusinessCoworkerBusinessParamSchema = z.object({
  businessId: z.coerce.number().int().positive(),
});
export type BusinessCoworkerBusinessParamSchemaType = z.infer<
  typeof BusinessCoworkerBusinessParamSchema
>;

export const BusinessCoworkerIdParamSchema = BusinessCoworkerBusinessParamSchema.extend({
  coworkerId: z.coerce.number().int().positive(),
});
export type BusinessCoworkerIdParamSchemaType = z.infer<typeof BusinessCoworkerIdParamSchema>;

export const CreateBusinessCoworkerSchema = z.object({
  name: z.string().trim().min(2, "نام باید حداقل ۲ کاراکتر باشد").max(200),
  phone: iranPhoneSchema.optional().nullable().or(z.literal("").transform(() => null)),
  specialty: z.string().trim().max(500).optional().nullable().or(z.literal("").transform(() => null)),
  description: z.string().trim().max(2000).optional().nullable().or(z.literal("").transform(() => null)),
  displayOrder: z.coerce.number().int().min(0).max(999).optional(),
});
export type CreateBusinessCoworkerSchemaType = z.infer<typeof CreateBusinessCoworkerSchema>;

export const UpdateBusinessCoworkerSchema = CreateBusinessCoworkerSchema.partial().extend({
  clearAvatar: formBoolean.optional(),
});
export type UpdateBusinessCoworkerSchemaType = z.infer<typeof UpdateBusinessCoworkerSchema>;
