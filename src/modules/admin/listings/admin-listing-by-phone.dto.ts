import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";

export const AdminListingByPhoneQuery = z.object({
  phone: iranPhoneSchema,
});

export type AdminListingByPhoneQueryType = z.infer<typeof AdminListingByPhoneQuery>;
