import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";

import { serviceProfiles, serviceTrustVerifications, supplierTrustVerifications } from "@/config";
import { AppError, type DBService } from "@/core";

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
