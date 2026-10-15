import { and, eq, inArray, isNull } from "drizzle-orm";

import {
  businessProfiles,
  equipmentBusinessProfiles,
  inputsBusinessProfiles,
  productBusinessProfiles,
} from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { coalesceChildBusinessLogoPath } from "@modules/business/business-brand.utils";

export type SellerBadgePreview = {
  slug: string;
  label: string;
};

export type SellerBusinessPreview = {
  id: number;
  slug: string;
  name: string | null;
  kind: "PRODUCT" | "INPUTS" | "EQUIPMENT";
  trustLevel: number;
  trustScore: number | null;
  logoPath: string | null;
  contactPhone: string | null;
  badges: SellerBadgePreview[];
};

const trustBadges = (trustLevel: number): SellerBadgePreview[] => {
  if (trustLevel >= 3) {
    return [{ slug: "gold", label: "منتخب اول کشاورز" }];
  }
  if (trustLevel >= 2) {
    return [{ slug: "verified", label: "تأییدشده" }];
  }
  return [];
};

const toPreview = (row: {
  id: number;
  slug: string;
  logoPath: string | null;
  contactPhone: string | null;
  trustLevel: number;
  trustScore: number | null;
  productName: string | null;
  productStatus: string | null;
  inputsName: string | null;
  inputsStatus: string | null;
  equipmentName: string | null;
  equipmentStatus: string | null;
}): SellerBusinessPreview | null => {
  const productActive = row.productStatus === "ACTIVE";
  const inputsActive = row.inputsStatus === "ACTIVE";
  const equipmentActive = row.equipmentStatus === "ACTIVE";
  if (!productActive && !inputsActive && !equipmentActive) return null;

  const kind = productActive ? "PRODUCT" : inputsActive ? "INPUTS" : "EQUIPMENT";
  const name = productActive
    ? row.productName
    : inputsActive
      ? row.inputsName
      : row.equipmentName;
  const trustLevel = row.trustLevel ?? 1;

  return {
    id: row.id,
    slug: row.slug,
    name: name?.trim() || null,
    kind,
    trustLevel,
    trustScore: row.trustScore ?? null,
    logoPath: row.logoPath,
    contactPhone: row.contactPhone,
    badges: trustBadges(trustLevel),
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
      logoPath: coalesceChildBusinessLogoPath,
      contactPhone: businessProfiles.contactPhone,
      trustLevel: businessProfiles.trustLevel,
      trustScore: businessProfiles.trustScore,
      productName: productBusinessProfiles.name,
      productStatus: productBusinessProfiles.status,
      inputsName: inputsBusinessProfiles.name,
      inputsStatus: inputsBusinessProfiles.status,
      equipmentName: equipmentBusinessProfiles.name,
      equipmentStatus: equipmentBusinessProfiles.status,
    })
    .from(businessProfiles)
    .leftJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
    .leftJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
    .leftJoin(
      equipmentBusinessProfiles,
      eq(equipmentBusinessProfiles.businessId, businessProfiles.id),
    )
    .where(
      and(
        inArray(businessProfiles.ownerUserId, ids),
        eq(businessProfiles.status, "ACTIVE"),
        isNull(businessProfiles.deletedAt),
      ),
    );

  for (const row of rows) {
    if (row.ownerUserId == null) continue;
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
