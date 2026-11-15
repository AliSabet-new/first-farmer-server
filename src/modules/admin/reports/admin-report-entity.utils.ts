import { and, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";

import {
  articles,
  businessProfiles,
  classifiedListings,
  equipmentBusinessProfiles,
  equipmentSupplyRequests,
  inputsBusinessProfiles,
  inputsSupplyRequests,
  ownerProductRegistrations,
  productBusinessProfiles,
  productSupplyRequests,
  serviceOfferings,
  serviceProfiles,
  serviceRequests,
  users,
} from "@/config";
import type { REPORT_ENTITY_TYPES } from "@/config/schema/enums";
import type { DbOrTx } from "@/common/types/db.types";

type ReportEntityType = (typeof REPORT_ENTITY_TYPES)[number];

export type AdminReportEntityLink = {
  href: string;
  label: string;
};

export type AdminReportEntitySummary = {
  title: string | null;
  status: string | null;
  subtitle: string | null;
  href: string | null;
  adminHref: string | null;
  links: AdminReportEntityLink[];
  missing: boolean;
};

const BUSINESS_STACK_LABELS = {
  PRODUCT: "محصول",
  INPUTS: "نهاده",
  EQUIPMENT: "تجهیزات",
} as const;

const SERVICE_CATEGORY_LABELS: Record<string, string> = {
  DRONE: "پهپاد / سم‌پاشی",
  COMBINE: "کمباین",
  LAB: "آزمایشگاه",
  GREENHOUSE: "خدمات گلخانه",
};

export type AdminReportPersonSummary = {
  userId: number;
  name: string | null;
  phone: string | null;
  role: string;
  href: string;
};

export type AdminReportEntityContext = {
  entity: AdminReportEntitySummary;
  reportedPerson: AdminReportPersonSummary | null;
};

const formatUserName = (firstName?: string | null, lastName?: string | null) => {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  return name || null;
};

const person = (
  userId: number | null,
  firstName: string | null | undefined,
  lastName: string | null | undefined,
  phone: string | null | undefined,
  role: string,
): AdminReportPersonSummary | null => {
  if (userId == null) return null;
  return {
    userId,
    name: formatUserName(firstName, lastName),
    phone: phone?.trim() || null,
    role,
    href: `/users/${userId}`,
  };
};

const emptyEntity = (overrides?: Partial<AdminReportEntitySummary>): AdminReportEntitySummary => ({
  title: null,
  status: null,
  subtitle: null,
  href: null,
  adminHref: null,
  links: [],
  missing: true,
  ...overrides,
});

const entitySummary = (
  input: Omit<AdminReportEntitySummary, "links" | "missing"> & {
    links?: AdminReportEntityLink[];
    missing?: boolean;
  },
): AdminReportEntitySummary => ({
  title: input.title,
  status: input.status,
  subtitle: input.subtitle,
  href: input.href,
  adminHref: input.adminHref,
  links: input.links ?? [],
  missing: input.missing ?? false,
});

async function loadUser(
  tx: DbOrTx,
  userId: number,
): Promise<{ id: number; firstName: string | null; lastName: string | null; phone: string | null } | null> {
  const [row] = await tx
    .select({
      id: users.id,
      firstName: users.firstName,
      lastName: users.lastName,
      phone: users.phone,
    })
    .from(users)
    .where(and(eq(users.id, userId), isNull(users.deletedAt)))
    .limit(1);
  return row ?? null;
}

export async function resolveAdminReportEntityContext(
  tx: DbOrTx,
  entityType: ReportEntityType,
  entityId: number,
  options?: { preferredKind?: string | null },
): Promise<AdminReportEntityContext> {
  const preferredKind = options?.preferredKind?.trim().toUpperCase() || null;

  switch (entityType) {
    case "CLASSIFIED": {
      const [row] = await tx
        .select({
          id: classifiedListings.id,
          title: classifiedListings.title,
          status: classifiedListings.status,
          approvalStatus: classifiedListings.approvalStatus,
          userId: classifiedListings.userId,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
        })
        .from(classifiedListings)
        .leftJoin(users, eq(classifiedListings.userId, users.id))
        .where(and(eq(classifiedListings.id, entityId), isNull(classifiedListings.deletedAt)))
        .limit(1);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };
      return {
        entity: entitySummary({
          title: row.title,
          status: row.approvalStatus || row.status,
          subtitle: null,
          href: `/ads/${row.id}`,
          adminHref: `/admin/classified-listings?detail=${row.id}`,
        }),
        reportedPerson: person(row.userId, row.firstName, row.lastName, row.phone, "صاحب آگهی"),
      };
    }

    case "OWNER_PRODUCT": {
      const [row] = await tx
        .select({
          id: ownerProductRegistrations.id,
          title: ownerProductRegistrations.title,
          status: ownerProductRegistrations.status,
          approvalStatus: ownerProductRegistrations.approvalStatus,
          userId: ownerProductRegistrations.userId,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
        })
        .from(ownerProductRegistrations)
        .leftJoin(users, eq(ownerProductRegistrations.userId, users.id))
        .where(and(eq(ownerProductRegistrations.id, entityId), isNull(ownerProductRegistrations.deletedAt)))
        .limit(1);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };
      return {
        entity: entitySummary({
          title: row.title?.trim() || `محصول #${row.id}`,
          status: row.approvalStatus || row.status,
          subtitle: null,
          href: `/products/${row.id}`,
          adminHref: `/admin/owner-products?detail=${row.id}`,
        }),
        reportedPerson: person(row.userId, row.firstName, row.lastName, row.phone, "صاحب محصول"),
      };
    }

    case "LISTING": {
      const classified = await resolveAdminReportEntityContext(tx, "CLASSIFIED", entityId, options);
      if (!classified.entity.missing) return classified;
      return resolveAdminReportEntityContext(tx, "OWNER_PRODUCT", entityId, options);
    }

    case "USER": {
      const row = await loadUser(tx, entityId);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };
      const name = formatUserName(row.firstName, row.lastName);
      return {
        entity: entitySummary({
          title: name || row.phone || `کاربر #${row.id}`,
          status: null,
          subtitle: row.phone,
          href: `/users/${row.id}`,
          adminHref: `/admin/users?detail=${row.id}`,
        }),
        reportedPerson: person(row.id, row.firstName, row.lastName, row.phone, "کاربر گزارش‌شده"),
      };
    }

    case "ARTICLE": {
      const [row] = await tx
        .select({
          id: articles.id,
          title: articles.title,
          slug: articles.slug,
          status: articles.status,
          authorUserId: articles.authorUserId,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
        })
        .from(articles)
        .leftJoin(users, eq(articles.authorUserId, users.id))
        .where(and(eq(articles.id, entityId), isNull(articles.deletedAt)))
        .limit(1);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };
      return {
        entity: entitySummary({
          title: row.title,
          status: row.status,
          subtitle: row.slug,
          href: `/blog/${row.slug || row.id}`,
          adminHref: `/admin/articles?detail=${row.id}`,
        }),
        reportedPerson: person(row.authorUserId, row.firstName, row.lastName, row.phone, "نویسنده"),
      };
    }

    case "BUSINESS": {
      const [row] = await tx
        .select({
          id: businessProfiles.id,
          slug: businessProfiles.slug,
          status: businessProfiles.status,
          ownerUserId: businessProfiles.ownerUserId,
          productName: productBusinessProfiles.name,
          inputsName: inputsBusinessProfiles.name,
          equipmentName: equipmentBusinessProfiles.name,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
        })
        .from(businessProfiles)
        .leftJoin(productBusinessProfiles, eq(productBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(inputsBusinessProfiles, eq(inputsBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(equipmentBusinessProfiles, eq(equipmentBusinessProfiles.businessId, businessProfiles.id))
        .leftJoin(users, eq(businessProfiles.ownerUserId, users.id))
        .where(and(eq(businessProfiles.id, entityId), isNull(businessProfiles.deletedAt)))
        .limit(1);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };

      const stacks = (
        [
          row.productName?.trim()
            ? {
                kind: "PRODUCT" as const,
                name: row.productName.trim(),
                href: `/product-suppliers/${row.slug}`,
              }
            : null,
          row.inputsName?.trim()
            ? {
                kind: "INPUTS" as const,
                name: row.inputsName.trim(),
                href: `/inputs-suppliers/${row.slug}`,
              }
            : null,
          row.equipmentName?.trim()
            ? {
                kind: "EQUIPMENT" as const,
                name: row.equipmentName.trim(),
                href: `/equipment-suppliers/${row.slug}`,
              }
            : null,
        ] as const
      ).filter((stack): stack is NonNullable<typeof stack> => Boolean(stack));

      const selected =
        (preferredKind
          ? stacks.find((stack) => stack.kind === preferredKind)
          : null) ??
        (stacks.length === 1 ? stacks[0] : null);

      if (!selected) {
        return {
          entity: entitySummary({
            title: row.slug,
            status: row.status,
            subtitle: "تأمین‌کننده",
            href: null,
            adminHref: `/admin/businesses?detail=${row.id}`,
          }),
          reportedPerson: person(
            row.ownerUserId,
            row.firstName,
            row.lastName,
            row.phone,
            "صاحب تأمین‌کننده",
          ),
        };
      }

      return {
        entity: entitySummary({
          title: selected.name,
          status: row.status,
          subtitle: `${BUSINESS_STACK_LABELS[selected.kind]} · ${row.slug}`,
          href: selected.href,
          adminHref: `/admin/businesses?detail=${row.id}`,
        }),
        reportedPerson: person(
          row.ownerUserId,
          row.firstName,
          row.lastName,
          row.phone,
          "صاحب تأمین‌کننده",
        ),
      };
    }

    case "SERVICE_PROFILE": {
      const [row] = await tx
        .select({
          id: serviceProfiles.id,
          name: serviceProfiles.name,
          slug: serviceProfiles.slug,
          status: serviceProfiles.status,
          ownerUserId: serviceProfiles.ownerUserId,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
        })
        .from(serviceProfiles)
        .leftJoin(users, eq(serviceProfiles.ownerUserId, users.id))
        .where(and(eq(serviceProfiles.id, entityId), isNull(serviceProfiles.deletedAt)))
        .limit(1);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };
      return {
        entity: entitySummary({
          title: row.name,
          status: row.status,
          subtitle: row.slug,
          href: `/service-providers/${row.slug}`,
          adminHref: `/admin/service-profiles?detail=${row.id}`,
        }),
        reportedPerson: person(row.ownerUserId, row.firstName, row.lastName, row.phone, "خدمات‌دهنده"),
      };
    }

    case "PRODUCT_SUPPLY_REQUEST":
    case "INPUTS_SUPPLY_REQUEST":
    case "EQUIPMENT_SUPPLY_REQUEST": {
      const table =
        entityType === "INPUTS_SUPPLY_REQUEST"
          ? inputsSupplyRequests
          : entityType === "EQUIPMENT_SUPPLY_REQUEST"
            ? equipmentSupplyRequests
            : productSupplyRequests;
      const stack =
        entityType === "INPUTS_SUPPLY_REQUEST"
          ? "INPUTS"
          : entityType === "EQUIPMENT_SUPPLY_REQUEST"
            ? "EQUIPMENT"
            : "PRODUCT";
      const adminHref =
        stack === "INPUTS"
          ? "/admin/inputs-marketplace-requests"
          : stack === "EQUIPMENT"
            ? "/admin/equipment-marketplace-requests"
            : "/admin/marketplace-requests";

      const [row] = await tx
        .select({
          id: table.id,
          title: table.title,
          status: table.status,
          requesterUserId: table.requesterUserId,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
        })
        .from(table)
        .leftJoin(users, eq(table.requesterUserId, users.id))
        .where(and(eq(table.id, entityId), isNull(table.deletedAt)))
        .limit(1);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };

      const stackQuery = stack === "PRODUCT" ? "" : `?stack=${stack}`;
      return {
        entity: entitySummary({
          title: row.title,
          status: row.status,
          subtitle: stack === "PRODUCT" ? "محصول" : stack === "INPUTS" ? "نهاده" : "تجهیزات",
          href: `/profile/requests/${row.id}${stackQuery}`,
          adminHref: `${adminHref}?detail=${row.id}`,
        }),
        reportedPerson: person(
          row.requesterUserId,
          row.firstName,
          row.lastName,
          row.phone,
          "درخواست‌دهنده تأمین",
        ),
      };
    }

    case "SERVICE_REQUEST": {
      const [row] = await tx
        .select({
          id: serviceRequests.id,
          title: serviceRequests.title,
          status: serviceRequests.status,
          category: serviceRequests.category,
          requesterUserId: serviceRequests.requesterUserId,
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
        })
        .from(serviceRequests)
        .leftJoin(users, eq(serviceRequests.requesterUserId, users.id))
        .where(and(eq(serviceRequests.id, entityId), isNull(serviceRequests.deletedAt)))
        .limit(1);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };
      return {
        entity: entitySummary({
          title: row.title,
          status: row.status,
          subtitle: SERVICE_CATEGORY_LABELS[row.category] ?? row.category,
          href: `/services/jobs/${row.id}`,
          adminHref: `/admin/service-requests?detail=${row.id}`,
        }),
        reportedPerson: person(
          row.requesterUserId,
          row.firstName,
          row.lastName,
          row.phone,
          "درخواست‌دهنده خدمت",
        ),
      };
    }

    case "SERVICE_OFFERING": {
      const owner = alias(users, "offering_owner");
      const [row] = await tx
        .select({
          id: serviceOfferings.id,
          title: serviceOfferings.title,
          status: serviceOfferings.status,
          category: serviceOfferings.category,
          serviceProfileId: serviceOfferings.serviceProfileId,
          profileName: serviceProfiles.name,
          profileSlug: serviceProfiles.slug,
          ownerUserId: serviceProfiles.ownerUserId,
          firstName: owner.firstName,
          lastName: owner.lastName,
          phone: owner.phone,
        })
        .from(serviceOfferings)
        .innerJoin(serviceProfiles, eq(serviceOfferings.serviceProfileId, serviceProfiles.id))
        .leftJoin(owner, eq(serviceProfiles.ownerUserId, owner.id))
        .where(and(eq(serviceOfferings.id, entityId), isNull(serviceOfferings.deletedAt)))
        .limit(1);
      if (!row) return { entity: emptyEntity(), reportedPerson: null };
      return {
        entity: entitySummary({
          title: row.title,
          status: row.status,
          subtitle:
            row.profileName ||
            SERVICE_CATEGORY_LABELS[row.category ?? ""] ||
            row.category,
          href: row.profileSlug ? `/service-providers/${row.profileSlug}` : null,
          adminHref: row.serviceProfileId
            ? `/admin/service-profiles?detail=${row.serviceProfileId}`
            : `/admin/service-profiles`,
        }),
        reportedPerson: person(
          row.ownerUserId,
          row.firstName,
          row.lastName,
          row.phone,
          "خدمات‌دهنده",
        ),
      };
    }

    default:
      return {
        entity: emptyEntity({
          title: `${entityType} #${entityId}`,
          missing: true,
        }),
        reportedPerson: null,
      };
  }
}
