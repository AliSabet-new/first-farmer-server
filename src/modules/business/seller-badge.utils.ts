import { and, eq, inArray, isNull } from "drizzle-orm";

import {
  businessProfiles,
  inputsBusinessProfiles,
  productBusinessProfiles,
} from "@/config";
import type { DbOrTx } from "@/common/types/db.types";

export type SellerBadgePreview = {
  slug: string;
  label: string;
};

export type SellerBusinessPreview = {
  id: number;
  slug: string;
  name: string | null;
  kind: "PRODUCT" | "INPUTS";
  trustLevel: number;
  logoPath: string | null;
  contactPhone: string | null;
  badges: SellerBadgePreview[];
};

const toPreview = (row: {
  id: number;
  slug: string;
  logoPath: string | null;
  contactPhone: string | null;
  productName: string | null;
  productStatus: string | null;
  inputsName: string | null;
  inputsStatus: string | null;
}): SellerBusinessPreview | null => {
  const productActive = row.productStatus === "ACTIVE";
  const inputsActive = row.inputsStatus === "ACTIVE";
  if (!productActive && !inputsActive) return null;

  const kind = productActive ? "PRODUCT" : "INPUTS";
  const name = productActive ? row.productName : row.inputsName;

  return {
    id: row.id,
    slug: row.slug,
    name: name?.trim() || null,
    kind,
    trustLevel: 2,
    logoPath: row.logoPath,
    contactPhone: row.contactPhone,
    badges: [],
  };
};

export async function fetchSellerBusinessByUserIds(
  db: DbOrTx,
  userIds: number[],
): Promise<Map<number, SellerBusinessPreview>> {
  const ids = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))];
  const map = new Map<number, SellerBusinessPreview>();
  if (ids.length === 0) return map;

  const rows = await db
    .select({
      ownerUserId: businessProfiles.ownerUserId,
      id: businessProfiles.id,
      slug: businessProfiles.slug,
      logoPath: businessProfiles.logoPath,
      contactPhone: businessProfiles.contactPhone,
      productName: productBusinessProfiles.name,
      productStatus: productBusinessProfiles.status,
      inputsName: inputsBusinessProfiles.name,
      inputsStatus: inputsBusinessProfiles.status,
    })
    .from(businessProfiles)
    .leftJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
    .leftJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
    .where(
      and(
        inArray(businessProfiles.ownerUserId, ids),
        eq(businessProfiles.status, "ACTIVE"),
        isNull(businessProfiles.deletedAt),
      ),
    );

  for (const row of rows) {
    const preview = toPreview(row);
    if (!preview) continue;
    map.set(row.ownerUserId, preview);
  }

  return map;
}

export async function fetchSellerBusinessByUserId(db: DbOrTx, userId: number | null | undefined) {
  if (userId == null) return null;
  const map = await fetchSellerBusinessByUserIds(db, [userId]);
  return map.get(userId) ?? null;
}
