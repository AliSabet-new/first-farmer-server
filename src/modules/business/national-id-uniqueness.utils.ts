import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";

import {
  businessApplications,
  businessProfiles,
  serviceApplications,
  serviceProfiles,
  serviceTrustVerifications,
  supplierTrustVerifications,
} from "@/config";
import type { DbOrTx } from "@/common/types/db.types";
import { AppError, type DBService } from "@/core";
import { TRUST_LEVEL } from "@modules/business/supplier-trust.constants";
import { SERVICE_TRUST_LEVEL } from "@modules/service-providers/service-trust.constants";

const DUPLICATE_NATIONAL_ID_MESSAGE =
  "این کد ملی قبلاً برای تأمین‌کننده یا خدمات‌دهنده دیگری ثبت شده است.";

type AssertNationalIdOpts = {
  /** Current supplier verification row when re-checking on admin approve. */
  excludeVerificationId?: number;
  /** Current service trust verification row when re-checking on admin approve. */
  excludeServiceVerificationId?: number;
  /** Current service profile when updating identity. */
  excludeServiceProfileId?: number;
};

/** Pull کد ملی from specialty / identity payloads when nested variously. */
export function extractNationalIdFromPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;
  const direct = root.nationalId;
  if (typeof direct === "string" && /^\d{10}$/.test(direct.trim())) return direct.trim();
  const identity = root.identity;
  if (identity && typeof identity === "object") {
    const nested = (identity as Record<string, unknown>).nationalId;
    if (typeof nested === "string" && /^\d{10}$/.test(nested.trim())) return nested.trim();
  }
  for (const value of Object.values(root)) {
    if (!value || typeof value !== "object") continue;
    const nested = extractNationalIdFromPayload(value);
    if (nested) return nested;
  }
  return null;
}

export type RegistrationIdentity = {
  nationalId: string;
  referralCode: string | null;
};

/** Identity collected on the registration form (کد ملی، کد معرف). */
export function extractRegistrationIdentity(payload: unknown): RegistrationIdentity | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const root = payload as Record<string, unknown>;
  const identity = root.identity;
  if (identity && typeof identity === "object" && !Array.isArray(identity)) {
    const row = identity as Record<string, unknown>;
    const nationalId = typeof row.nationalId === "string" ? row.nationalId.trim() : "";
    const referralCode = typeof row.referralCode === "string" ? row.referralCode.trim() : "";
    if (/^\d{10}$/.test(nationalId)) {
      return { nationalId, referralCode: referralCode || null };
    }
  }
  for (const value of Object.values(root)) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const nested = extractRegistrationIdentity(value);
    if (nested) return nested;
  }
  return null;
}

/**
 * Registration already collected identity, so approving the application
 * grants the verified badge without a second user form.
 */
export async function grantRegistrationTrust(
  tx: DbOrTx,
  input: {
    domain: "GOODS" | "SERVICE";
    profileId: number;
    userId: number;
    reviewerId: number;
    identity: RegistrationIdentity;
  },
) {
  const now = new Date();
  const payload = {
    identity: {
      nationalId: input.identity.nationalId,
      referralCode: input.identity.referralCode,
    },
    source: "REGISTRATION",
  };

  if (input.domain === "GOODS") {
    const [existing] = await tx
      .select({ id: supplierTrustVerifications.id })
      .from(supplierTrustVerifications)
      .where(
        and(
          eq(supplierTrustVerifications.businessId, input.profileId),
          eq(supplierTrustVerifications.kind, "SPECIALTY"),
          inArray(supplierTrustVerifications.status, ["PENDING", "APPROVED"]),
        ),
      )
      .limit(1);

    if (!existing) {
    await tx.insert(supplierTrustVerifications).values({
      businessId: input.profileId,
      userId: input.userId,
      status: "APPROVED",
      kind: "SPECIALTY",
      targetLevel: TRUST_LEVEL.VERIFIED,
      payload,
      documents: [],
      nationalId: input.identity.nationalId,
      reviewedBy: input.reviewerId,
      reviewedAt: now,
    });
    }

    const [profile] = await tx
      .select({ trustLevel: businessProfiles.trustLevel })
      .from(businessProfiles)
      .where(eq(businessProfiles.id, input.profileId))
      .limit(1);
    if ((profile?.trustLevel ?? TRUST_LEVEL.BASE) < TRUST_LEVEL.VERIFIED) {
      await tx
        .update(businessProfiles)
        .set({ trustLevel: TRUST_LEVEL.VERIFIED })
        .where(eq(businessProfiles.id, input.profileId));
    }

    await tx
      .update(serviceProfiles)
      .set({ nationalId: input.identity.nationalId })
      .where(and(eq(serviceProfiles.ownerUserId, input.userId), isNull(serviceProfiles.deletedAt)));
    return;
  }

  const [existing] = await tx
    .select({ id: serviceTrustVerifications.id })
    .from(serviceTrustVerifications)
    .where(
      and(
        eq(serviceTrustVerifications.serviceProfileId, input.profileId),
        eq(serviceTrustVerifications.kind, "SPECIALTY"),
        inArray(serviceTrustVerifications.status, ["PENDING", "APPROVED"]),
      ),
    )
      .limit(1);

  if (!existing) {
  await tx.insert(serviceTrustVerifications).values({
    serviceProfileId: input.profileId,
    userId: input.userId,
    status: "APPROVED",
    kind: "SPECIALTY",
    targetLevel: SERVICE_TRUST_LEVEL.VERIFIED,
    payload,
    documents: [],
    nationalId: input.identity.nationalId,
    reviewedBy: input.reviewerId,
    reviewedAt: now,
  });
  }

  const [profile] = await tx
    .select({ trustLevel: serviceProfiles.trustLevel })
    .from(serviceProfiles)
    .where(eq(serviceProfiles.id, input.profileId))
    .limit(1);
  await tx
    .update(serviceProfiles)
    .set({
      nationalId: input.identity.nationalId,
      ...((profile?.trustLevel ?? SERVICE_TRUST_LEVEL.BASE) < SERVICE_TRUST_LEVEL.VERIFIED
        ? { trustLevel: SERVICE_TRUST_LEVEL.VERIFIED }
        : {}),
    })
    .where(eq(serviceProfiles.id, input.profileId));
}

/** New registration identity, or an account an admin created, opens requests. */
export function applicationUnlocksRequests(payload: unknown): boolean {
  let value = payload;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return false;
    }
  }
  if (extractRegistrationIdentity(value)) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return (value as Record<string, unknown>).adminUnlocked === true;
}

/**
 * Approved applications from the new registration (or admin create) raise trust
 * so the request lock opens. Older applications without that identity stay locked.
 */
export async function unlockRequestsFromApprovedApplication(
  db: DbOrTx,
  input: {
    domain: "GOODS" | "SERVICE";
    userId: number;
    profileId: number;
    trustLevel: number | null | undefined;
  },
): Promise<number> {
  const verified = input.domain === "GOODS" ? TRUST_LEVEL.VERIFIED : SERVICE_TRUST_LEVEL.VERIFIED;
  const current = input.trustLevel ?? 1;
  if (current >= verified) return current;

  const rows =
    input.domain === "GOODS"
      ? await db
          .select({
            kindPayload: businessApplications.kindPayload,
            linkedProfileId: businessApplications.businessId,
          })
          .from(businessApplications)
          .where(
            and(
              eq(businessApplications.userId, input.userId),
              eq(businessApplications.status, "APPROVED"),
              isNull(businessApplications.deletedAt),
            ),
          )
      : await db
          .select({
            kindPayload: serviceApplications.kindPayload,
            linkedProfileId: serviceApplications.serviceProfileId,
          })
          .from(serviceApplications)
          .where(
            and(
              eq(serviceApplications.userId, input.userId),
              eq(serviceApplications.status, "APPROVED"),
              isNull(serviceApplications.deletedAt),
            ),
          );

  const unlocked = rows.some(
    (row) =>
      (row.linkedProfileId == null || row.linkedProfileId === input.profileId) &&
      applicationUnlocksRequests(row.kindPayload),
  );
  if (!unlocked) return current;

  if (input.domain === "GOODS") {
    await db
      .update(businessProfiles)
      .set({ trustLevel: TRUST_LEVEL.VERIFIED })
      .where(eq(businessProfiles.id, input.profileId));
    return TRUST_LEVEL.VERIFIED;
  }

  await db
    .update(serviceProfiles)
    .set({ trustLevel: SERVICE_TRUST_LEVEL.VERIFIED })
    .where(eq(serviceProfiles.id, input.profileId));
  return SERVICE_TRUST_LEVEL.VERIFIED;
}

/**
 * One Iranian national ID may only verify under a single user account.
 * Same user can reuse it across their own supplier / service profiles.
 */
export async function assertNationalIdAvailableForUser(
  db: DBService["instance"],
  nationalId: string,
  userId: number,
  opts: AssertNationalIdOpts = {},
) {
  const code = nationalId.trim();
  if (!/^\d{10}$/.test(code)) {
    throw new AppError("کد ملی نامعتبر است.", 400);
  }

  const verificationWhere = and(
    eq(supplierTrustVerifications.nationalId, code),
    inArray(supplierTrustVerifications.status, ["PENDING", "APPROVED"]),
    ne(supplierTrustVerifications.userId, userId),
    opts.excludeVerificationId != null
      ? ne(supplierTrustVerifications.id, opts.excludeVerificationId)
      : undefined,
  );

  const [otherVerification] = await db
    .select({ id: supplierTrustVerifications.id })
    .from(supplierTrustVerifications)
    .where(verificationWhere)
    .limit(1);

  if (otherVerification) {
    throw new AppError(DUPLICATE_NATIONAL_ID_MESSAGE, 409);
  }

  const serviceVerificationWhere = and(
    eq(serviceTrustVerifications.nationalId, code),
    inArray(serviceTrustVerifications.status, ["PENDING", "APPROVED"]),
    ne(serviceTrustVerifications.userId, userId),
    opts.excludeServiceVerificationId != null
      ? ne(serviceTrustVerifications.id, opts.excludeServiceVerificationId)
      : undefined,
  );

  const [otherServiceVerification] = await db
    .select({ id: serviceTrustVerifications.id })
    .from(serviceTrustVerifications)
    .where(serviceVerificationWhere)
    .limit(1);

  if (otherServiceVerification) {
    throw new AppError(DUPLICATE_NATIONAL_ID_MESSAGE, 409);
  }

  const serviceWhere = and(
    eq(serviceProfiles.nationalId, code),
    isNull(serviceProfiles.deletedAt),
    ne(serviceProfiles.ownerUserId, userId),
    opts.excludeServiceProfileId != null
      ? ne(serviceProfiles.id, opts.excludeServiceProfileId)
      : undefined,
  );

  const [otherService] = await db
    .select({ id: serviceProfiles.id })
    .from(serviceProfiles)
    .where(serviceWhere)
    .limit(1);

  if (otherService) {
    throw new AppError(DUPLICATE_NATIONAL_ID_MESSAGE, 409);
  }

  // specialtyPayload may embed identity before national_id column is set.
  const [payloadHit] = await db
    .select({ id: serviceProfiles.id })
    .from(serviceProfiles)
    .where(
      and(
        isNull(serviceProfiles.deletedAt),
        ne(serviceProfiles.ownerUserId, userId),
        opts.excludeServiceProfileId != null
          ? ne(serviceProfiles.id, opts.excludeServiceProfileId)
          : undefined,
        or(
          sql`JSON_UNQUOTE(JSON_EXTRACT(${serviceProfiles.specialtyPayload}, '$.nationalId')) = ${code}`,
          sql`JSON_UNQUOTE(JSON_EXTRACT(${serviceProfiles.specialtyPayload}, '$.identity.nationalId')) = ${code}`,
        ),
      ),
    )
    .limit(1);

  if (payloadHit) {
    throw new AppError(DUPLICATE_NATIONAL_ID_MESSAGE, 409);
  }
}
