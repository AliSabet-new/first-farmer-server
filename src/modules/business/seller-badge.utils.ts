import { and, eq, inArray, isNull } from "drizzle-orm";

import { businessProfiles, businessSupplierProfiles } from "@/config";
import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import type { DbOrTx } from "@/common/types/db.types";
import { parseSupplierRoles, type SupplierRole } from "@modules/supplier-application/supplier-application.utils";

export type SellerBadge = {
  slug: string;
  label: string;
};

export type SellerBusinessPreview = {
  id: number;
  slug: string;
  name: string | null;
  kind: string;
  trustLevel: number;
  logoPath: string | null;
  contactPhone: string | null;
  badges: SellerBadge[];
};

/** Persian labels + priority for supplier roles shown on ads/products. */
const SELLER_BADGE_ROLE_META: Record<SupplierRole, { label: string; priority: number }> = {
  LABORATORY: { label: "آزمایشگاه", priority: 1 },
  COLD_STORAGE: { label: "سردخانه", priority: 2 },
  PROCESSING_PLANT: { label: "کارخانه فرآوری", priority: 3 },
  SORTING: { label: "سورتینگ", priority: 4 },
  MARKET_STALL: { label: "میدان‌دار", priority: 5 },
  TRADING_COMPANY: { label: "شرکت بازرگانی", priority: 6 },
  EXPORTER: { label: "صادرکننده", priority: 7 },
  WHOLESALE: { label: "فروش عمده", priority: 8 },
  TRADER: { label: "تاجر", priority: 9 },
  BROKER: { label: "واسط", priority: 10 },
  FARMER: { label: "کشاورز", priority: 11 },
  OTHER: { label: "تأمین‌کننده", priority: 12 },
};

const BASE_SUPPLIER_BADGE: SellerBadge = { slug: "SUPPLIER", label: "تأمین‌کننده" };

export const resolveSellerBadgesFromRoles = (roles: SupplierRole[]): SellerBadge[] => {
  const bySlug = new Map<string, SellerBadge & { priority: number }>();

  for (const role of roles) {
    const meta = SELLER_BADGE_ROLE_META[role];
    if (!meta) continue;
    if (!bySlug.has(role)) {
      bySlug.set(role, { slug: role, label: meta.label, priority: meta.priority });
    }
  }

  return [...bySlug.values()]
    .sort((a, b) => a.priority - b.priority)
    .map(({ slug, label }) => ({ slug, label }));
};

type SellerBusinessRow = {
  ownerUserId: number;
  id: number;
  slug: string;
  name: string | null;
  kind: string | null;
  trustLevel: number | null;
  logoPath: string | null;
  contactPhone: string | null;
  supplierRoles: unknown;
};

const toPreview = (row: SellerBusinessRow): SellerBusinessPreview => {
  const roles = parseSupplierRoles(row.supplierRoles);
  const roleBadges = resolveSellerBadgesFromRoles(roles);
  const badges = roleBadges.length > 0 ? roleBadges : [BASE_SUPPLIER_BADGE];
  const logoUrl = toPublicStoragePath(row.logoPath) ?? row.logoPath ?? null;

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    kind: row.kind ?? "SUPPLIER",
    trustLevel: row.trustLevel ?? 1,
    logoPath: logoUrl,
    contactPhone: row.contactPhone?.trim() || null,
    badges,
  };
};

/** Batch-load ACTIVE supplier businesses + badges for listing owners. */
export const fetchSellerBusinessByUserIds = async (
  db: DbOrTx,
  userIds: number[],
): Promise<Map<number, SellerBusinessPreview>> => {
  const map = new Map<number, SellerBusinessPreview>();
  const uniqueIds = [...new Set(userIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (uniqueIds.length === 0) return map;

  const rows = await db
    .select({
      ownerUserId: businessProfiles.ownerUserId,
      id: businessProfiles.id,
      slug: businessProfiles.slug,
      name: businessProfiles.name,
      kind: businessProfiles.kind,
      trustLevel: businessProfiles.trustLevel,
      logoPath: businessProfiles.logoPath,
      contactPhone: businessProfiles.contactPhone,
      supplierRoles: businessSupplierProfiles.supplierRoles,
    })
    .from(businessProfiles)
    .leftJoin(businessSupplierProfiles, eq(businessSupplierProfiles.businessId, businessProfiles.id))
    .where(
      and(
        inArray(businessProfiles.ownerUserId, uniqueIds),
        eq(businessProfiles.kind, "SUPPLIER"),
        eq(businessProfiles.status, "ACTIVE"),
        isNull(businessProfiles.deletedAt),
      ),
    );

  // Prefer higher trust / newer id when a user has multiple supplier businesses.
  const sorted = [...rows].sort((a, b) => {
    const trustDiff = (b.trustLevel ?? 0) - (a.trustLevel ?? 0);
    if (trustDiff !== 0) return trustDiff;
    return b.id - a.id;
  });

  for (const row of sorted) {
    if (map.has(row.ownerUserId)) continue;
    map.set(row.ownerUserId, toPreview(row));
  }

  return map;
};

/** Convenience: badges-only map for feed packing. */
export const fetchSellerBadgesByUserIds = async (
  db: DbOrTx,
  userIds: number[],
): Promise<Map<number, SellerBadge[]>> => {
  const businesses = await fetchSellerBusinessByUserIds(db, userIds);
  const map = new Map<number, SellerBadge[]>();
  for (const [userId, business] of businesses) {
    map.set(userId, business.badges);
  }
  return map;
};
