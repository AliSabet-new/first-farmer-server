import { eq } from "drizzle-orm";

import { businessProfiles } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";

/** Bump supplier/business last activity timestamp for feed + profile badges. */
export const touchBusinessLastActive = async (
  db: DbOrTx,
  businessId: number,
  at: Date = new Date(),
) => {
  await db
    .update(businessProfiles)
    .set({ lastActiveAt: at })
    .where(eq(businessProfiles.id, businessId));
};
