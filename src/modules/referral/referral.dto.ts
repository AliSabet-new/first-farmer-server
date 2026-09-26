import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";

export const ReferralCheckPhoneBody = z.object({
  phone: iranPhoneSchema,
});

export type ReferralCheckPhoneBodyType = z.infer<typeof ReferralCheckPhoneBody>;
