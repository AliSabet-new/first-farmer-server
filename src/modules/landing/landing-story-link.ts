import { and, desc, eq, gte, inArray, isNull, like, or } from "drizzle-orm";

import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import { persianContainsWhere, persianLike } from "@/common/utils/persian-search.utils";
import { toLatinDigits } from "@/common/utils/phone";
import {
  businessProfiles,
  classifiedListings,
  equipmentBusinessProfiles,
  inputsBusinessProfiles,
  ownerProductRegistrations,
  productBusinessProfiles,
  serviceProfiles,
  users,
} from "@/config";
import { dbServiceInstance } from "@/core";
import { TRUST_LEVEL } from "@modules/business/supplier-trust.constants";
import { fetchClassifiedCoverMap, fetchOwnerProductCoverMap } from "@modules/listing/listing-media.utils";

export const STORY_ATTACHMENT_KINDS = ["SUPPLIER", "PROFILE", "SERVICE", "PRODUCT", "AD"] as const;

export type StoryAttachmentKind = (typeof STORY_ATTACHMENT_KINDS)[number];

export type StoryLinkCard = {
  kind: StoryAttachmentKind;
  id: number;
  href: string;
  title: string;
  label: string;
  imageUrl: string | null;
  subtitle: string | null;
};

const LABELS: Record<StoryAttachmentKind, string> = {
  SUPPLIER: "تأمین‌کننده",
  PROFILE: "پروفایل",
  SERVICE: "خدمات‌دهنده",
  PRODUCT: "محصول",
  AD: "آگهی",
};

const KIND_PATH: Record<"PRODUCT" | "INPUTS" | "EQUIPMENT", string> = {
  PRODUCT: "/product-suppliers",
  INPUTS: "/inputs-suppliers",
  EQUIPMENT: "/equipment-suppliers",
};

function needleOf(value?: string | null) {
  return toLatinDigits(value ?? "")
    .trim()
    .replace(/[%_\\]/g, "")
    .slice(0, 80);
}

function imageOf(path?: string | null) {
  return toPublicStoragePath(path);
}

function moneyLabel(price: string | null, negotiable: boolean) {
  if (negotiable) return "توافقی";
  const amount = Number(price);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return `${new Intl.NumberFormat("fa-IR").format(Math.round(amount))} تومان`;
}

function personName(row: { firstName: string | null; lastName: string | null; username: string | null }) {
  const full = [row.firstName, row.lastName].filter(Boolean).join(" ").trim();
  return full || row.username || "کاربر";
}

function supplierHref(kind: "PRODUCT" | "INPUTS" | "EQUIPMENT", slug: string) {
  return `${KIND_PATH[kind]}/${slug}`;
}

type SupplierRow = {
  id: number;
  name: string;
  slug: string;
  logoPath: string | null;
  businessKind: "PRODUCT" | "INPUTS" | "EQUIPMENT";
};

async function loadSuppliers(ids: number[] | null, needle: string, limit: number): Promise<SupplierRow[]> {
  const db = dbServiceInstance.instance;
  const queries = [
    db
      .select({
        id: businessProfiles.id,
        name: productBusinessProfiles.name,
        slug: businessProfiles.slug,
        logoPath: productBusinessProfiles.logoPath,
      })
      .from(businessProfiles)
      .innerJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
          eq(productBusinessProfiles.status, "ACTIVE"),
          ids ? inArray(businessProfiles.id, ids) : undefined,
          needle ? persianLike(productBusinessProfiles.name, needle) : undefined,
        ),
      )
      .orderBy(desc(businessProfiles.id))
      .limit(limit),
    db
      .select({
        id: businessProfiles.id,
        name: inputsBusinessProfiles.name,
        slug: businessProfiles.slug,
        logoPath: inputsBusinessProfiles.logoPath,
      })
      .from(businessProfiles)
      .innerJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
          eq(inputsBusinessProfiles.status, "ACTIVE"),
          ids ? inArray(businessProfiles.id, ids) : undefined,
          needle ? persianLike(inputsBusinessProfiles.name, needle) : undefined,
        ),
      )
      .orderBy(desc(businessProfiles.id))
      .limit(limit),
    db
      .select({
        id: businessProfiles.id,
        name: equipmentBusinessProfiles.name,
        slug: businessProfiles.slug,
        logoPath: equipmentBusinessProfiles.logoPath,
      })
      .from(businessProfiles)
      .innerJoin(equipmentBusinessProfiles, eq(equipmentBusinessProfiles.businessId, businessProfiles.id))
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
          eq(equipmentBusinessProfiles.status, "ACTIVE"),
          ids ? inArray(businessProfiles.id, ids) : undefined,
          needle ? persianLike(equipmentBusinessProfiles.name, needle) : undefined,
        ),
      )
      .orderBy(desc(businessProfiles.id))
      .limit(limit),
  ] as const;

  const [products, inputs, equipment] = await Promise.all(queries);
  return [
    ...products.map((row) => ({ ...row, businessKind: "PRODUCT" as const })),
    ...inputs.map((row) => ({ ...row, businessKind: "INPUTS" as const })),
    ...equipment.map((row) => ({ ...row, businessKind: "EQUIPMENT" as const })),
  ]
    .sort((a, b) => b.id - a.id)
    .slice(0, limit);
}

function supplierCard(row: SupplierRow): StoryLinkCard {
  return {
    kind: "SUPPLIER",
    id: row.id,
    href: supplierHref(row.businessKind, row.slug),
    title: row.name,
    label: LABELS.SUPPLIER,
    imageUrl: imageOf(row.logoPath),
    subtitle: row.businessKind === "INPUTS" ? "نهاده" : row.businessKind === "EQUIPMENT" ? "تجهیزات" : "محصول",
  };
}

async function loadProfiles(ids: number[] | null, needle: string, limit: number, revealPhone: boolean) {
  const db = dbServiceInstance.instance;
  const rows = await db
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      username: users.username,
      phone: users.phone,
      avatar: users.avatar,
    })
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        eq(users.isBanned, false),
        ids ? inArray(users.id, ids) : undefined,
        needle
          ? or(
              persianContainsWhere(
                [users.firstName, users.lastName, users.username],
                needle,
              ),
              like(users.phone, `%${needle}%`),
            )
          : undefined,
      ),
    )
    .orderBy(desc(users.id))
    .limit(limit);

  return rows.map((row) => ({
    kind: "PROFILE" as const,
    id: row.id,
    href: `/users/${row.id}`,
    title: personName(row),
    label: LABELS.PROFILE,
    imageUrl: imageOf(row.avatar),
    subtitle: revealPhone ? row.phone : row.username ? `@${row.username}` : null,
  }));
}

async function loadServices(ids: number[] | null, needle: string, limit: number) {
  const db = dbServiceInstance.instance;
  const rows = await db
    .select({
      id: serviceProfiles.id,
      name: serviceProfiles.name,
      slug: serviceProfiles.slug,
      logoPath: serviceProfiles.logoPath,
    })
    .from(serviceProfiles)
    .where(
      and(
        eq(serviceProfiles.status, "ACTIVE"),
        isNull(serviceProfiles.deletedAt),
        ids ? inArray(serviceProfiles.id, ids) : undefined,
        needle ? persianLike(serviceProfiles.name, needle) : undefined,
      ),
    )
    .orderBy(desc(serviceProfiles.id))
    .limit(limit);

  return rows.map((row) => ({
    kind: "SERVICE" as const,
    id: row.id,
    href: `/service-providers/${row.slug}`,
    title: row.name,
    label: LABELS.SERVICE,
    imageUrl: imageOf(row.logoPath),
    subtitle: null,
  }));
}

async function loadProducts(ids: number[] | null, needle: string, limit: number) {
  const db = dbServiceInstance.instance;
  const rows = await db
    .select({
      id: ownerProductRegistrations.id,
      title: ownerProductRegistrations.title,
      price: ownerProductRegistrations.price,
      isNegotiable: ownerProductRegistrations.isNegotiable,
    })
    .from(ownerProductRegistrations)
    .where(
      and(
        eq(ownerProductRegistrations.status, "ACTIVE"),
        eq(ownerProductRegistrations.approvalStatus, "APPROVED"),
        isNull(ownerProductRegistrations.deletedAt),
        ids ? inArray(ownerProductRegistrations.id, ids) : undefined,
        needle ? persianLike(ownerProductRegistrations.title, needle) : undefined,
      ),
    )
    .orderBy(desc(ownerProductRegistrations.id))
    .limit(limit);

  const covers = await fetchOwnerProductCoverMap(db, rows.map((row) => row.id));
  return rows.map((row) => ({
    kind: "PRODUCT" as const,
    id: row.id,
    href: `/products/${row.id}`,
    title: row.title?.trim() || "محصول",
    label: LABELS.PRODUCT,
    imageUrl: imageOf(covers.get(row.id)?.filePath),
    subtitle: moneyLabel(row.price, row.isNegotiable),
  }));
}

async function loadAds(ids: number[] | null, needle: string, limit: number) {
  const db = dbServiceInstance.instance;
  const rows = await db
    .select({
      id: classifiedListings.id,
      title: classifiedListings.title,
      price: classifiedListings.price,
      isNegotiable: classifiedListings.isNegotiable,
    })
    .from(classifiedListings)
    .where(
      and(
        eq(classifiedListings.status, "ACTIVE"),
        eq(classifiedListings.approvalStatus, "APPROVED"),
        isNull(classifiedListings.deletedAt),
        ids ? inArray(classifiedListings.id, ids) : undefined,
        needle ? persianLike(classifiedListings.title, needle) : undefined,
      ),
    )
    .orderBy(desc(classifiedListings.id))
    .limit(limit);

  const covers = await fetchClassifiedCoverMap(db, rows.map((row) => row.id));
  return rows.map((row) => ({
    kind: "AD" as const,
    id: row.id,
    href: `/ads/${row.id}`,
    title: row.title,
    label: LABELS.AD,
    imageUrl: imageOf(covers.get(row.id)?.filePath),
    subtitle: moneyLabel(row.price, row.isNegotiable),
  }));
}

async function loadKind(kind: StoryAttachmentKind, ids: number[] | null, needle: string, limit: number, revealPhone: boolean) {
  if (ids && ids.length === 0) return [];
  if (kind === "SUPPLIER") return (await loadSuppliers(ids, needle, limit)).map(supplierCard);
  if (kind === "PROFILE") return loadProfiles(ids, needle, limit, revealPhone);
  if (kind === "SERVICE") return loadServices(ids, needle, limit);
  if (kind === "PRODUCT") return loadProducts(ids, needle, limit);
  return loadAds(ids, needle, limit);
}

export async function searchStoryAttachments(kind: StoryAttachmentKind, query?: string | null) {
  return loadKind(kind, null, needleOf(query), 8, true);
}

export function storyLinkKey(link: { kind: StoryAttachmentKind; id: number }) {
  return `${link.kind}:${link.id}`;
}

export async function resolveStoryAttachments(targets: Array<{ kind: StoryAttachmentKind; id: number }>) {
  const byKind = new Map<StoryAttachmentKind, number[]>();
  for (const target of targets) {
    const list = byKind.get(target.kind) ?? [];
    if (!list.includes(target.id)) list.push(target.id);
    byKind.set(target.kind, list);
  }

  const cards = (
    await Promise.all(
      [...byKind.entries()].map(([kind, ids]) => loadKind(kind, ids, "", ids.length, false)),
    )
  ).flat();

  return new Map(cards.map((card) => [storyLinkKey(card), card]));
}
