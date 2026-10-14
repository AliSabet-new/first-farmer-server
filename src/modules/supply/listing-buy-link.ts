import { and, eq, inArray, isNull } from "drizzle-orm";

import { businessProfiles, listingBuyLinks } from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import type { BusinessKind, ListingMode } from "@/config/schema/enums";
import { AppError } from "@/core";

const BUY_LINK_REQUIRED = "لینک خرید الزامی است.";
const BUY_LINK_FORBIDDEN = "لینک خرید فقط برای فروشگاه‌های آنلاین مجاز است.";
const INQUIRY_BLOCKED = "خرید از این فروشگاه فقط از لینک خرید انجام می‌شود.";

export const assertHttpsBuyUrl = (raw: string): string => {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new AppError("لینک خرید نامعتبر است.", 400);
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new AppError("لینک خرید باید با https شروع شود.", 400);
  }
  if (parsed.toString().length > 512) {
    throw new AppError("لینک خرید نباید بیشتر از ۵۱۲ نویسه باشد.", 400);
  }
  return parsed.toString();
};

export const getListingMode = async (db: DbOrTx, businessId: number): Promise<ListingMode> => {
  const [row] = await db
    .select({ listingMode: businessProfiles.listingMode })
    .from(businessProfiles)
    .where(and(eq(businessProfiles.id, businessId), isNull(businessProfiles.deletedAt)))
    .limit(1);
  return row?.listingMode ?? "INQUIRY";
};

export const listingModesForBusinesses = async (
  db: DbOrTx,
  businessIds: number[],
): Promise<Map<number, ListingMode>> => {
  const modes = new Map<number, ListingMode>();
  if (businessIds.length === 0) return modes;
  const rows = await db
    .select({ id: businessProfiles.id, listingMode: businessProfiles.listingMode })
    .from(businessProfiles)
    .where(and(inArray(businessProfiles.id, businessIds), isNull(businessProfiles.deletedAt)));
  for (const row of rows) modes.set(row.id, row.listingMode);
  return modes;
};

export const assertBusinessAllowsInquiry = async (db: DbOrTx, businessId: number) => {
  const mode = await getListingMode(db, businessId);
  if (mode === "BUY_LINK") throw new AppError(INQUIRY_BLOCKED, 400);
};

const storedBuyUrl = async (db: DbOrTx, kind: BusinessKind, listingId: number): Promise<string | null> => {
  const [row] = await db
    .select({ url: listingBuyLinks.url })
    .from(listingBuyLinks)
    .where(
      and(
        eq(listingBuyLinks.kind, kind),
        eq(listingBuyLinks.listingId, listingId),
        isNull(listingBuyLinks.deletedAt),
      ),
    )
    .limit(1);
  return row?.url ?? null;
};

/** Active https link only when the business is a buy-link store. */
export const publicBuyUrl = async (
  db: DbOrTx,
  kind: BusinessKind,
  listingId: number,
  listingMode: ListingMode,
): Promise<string | null> => {
  if (listingMode !== "BUY_LINK") return null;
  return storedBuyUrl(db, kind, listingId);
};

export const activeBuyLinkIdSet = async (
  db: DbOrTx,
  kind: BusinessKind,
  listingIds: number[],
): Promise<Set<number>> => {
  const ids = new Set<number>();
  if (listingIds.length === 0) return ids;
  const rows = await db
    .select({ listingId: listingBuyLinks.listingId })
    .from(listingBuyLinks)
    .where(
      and(
        eq(listingBuyLinks.kind, kind),
        inArray(listingBuyLinks.listingId, listingIds),
        isNull(listingBuyLinks.deletedAt),
      ),
    );
  for (const row of rows) ids.add(row.listingId);
  return ids;
};

/**
 * Returns the URL to store, or null when the row should be left as it is.
 * Inquiry businesses cannot save a link. Buy-link businesses must have one.
 */
export const planListingBuyLink = async (
  db: DbOrTx,
  input: {
    businessId: number;
    kind: BusinessKind;
    listingId?: number;
    buyUrl?: string | null;
    phase: "create" | "update";
  },
): Promise<string | null> => {
  const mode = await getListingMode(db, input.businessId);
  const sent = input.buyUrl !== undefined;
  const raw = typeof input.buyUrl === "string" ? input.buyUrl.trim() : "";

  if (mode !== "BUY_LINK") {
    if (sent && raw) throw new AppError(BUY_LINK_FORBIDDEN, 400);
    return null;
  }

  if (raw) return assertHttpsBuyUrl(raw);

  if (input.phase === "update" && input.listingId != null && !sent) {
    const existing = await storedBuyUrl(db, input.kind, input.listingId);
    if (existing) return null;
  }

  throw new AppError(BUY_LINK_REQUIRED, 400);
};

export const saveListingBuyLink = async (
  db: DbOrTx,
  kind: BusinessKind,
  listingId: number,
  url: string,
) => {
  const [existing] = await db
    .select({ id: listingBuyLinks.id })
    .from(listingBuyLinks)
    .where(and(eq(listingBuyLinks.kind, kind), eq(listingBuyLinks.listingId, listingId)))
    .limit(1);

  if (existing) {
    await db
      .update(listingBuyLinks)
      .set({ url, deletedAt: null })
      .where(eq(listingBuyLinks.id, existing.id));
    return;
  }

  await db.insert(listingBuyLinks).values({ kind, listingId, url });
};

export const softDeleteListingBuyLink = async (db: DbOrTx, kind: BusinessKind, listingId: number) => {
  await db
    .update(listingBuyLinks)
    .set({ deletedAt: new Date() })
    .where(
      and(
        eq(listingBuyLinks.kind, kind),
        eq(listingBuyLinks.listingId, listingId),
        isNull(listingBuyLinks.deletedAt),
      ),
    );
};

export const ownerBuyLinkFields = async (db: DbOrTx, kind: BusinessKind, businessId: number, listingId: number) => {
  const [listingMode, buyUrl] = await Promise.all([
    getListingMode(db, businessId),
    storedBuyUrl(db, kind, listingId),
  ]);
  return { listingMode, buyUrl };
};
