import { AppError } from "@/core";

import { TRUST_LEVEL } from "@modules/business/supplier-trust.constants";

/** Lite trust on service profiles — 2 = docs verified (same threshold as supplier green). */
export const SERVICE_TRUST_LEVEL = {
  BASE: 1,
  VERIFIED: 2,
} as const;

export const SUPPLIER_VERIFICATION_REQUIRED_MESSAGE =
  "برای مشاهده درخواست‌های تأمین و ثبت پیشنهاد، ابتدا باید احراز هویت (نشان سبز) دریافت کنید.";

export const SERVICE_VERIFICATION_REQUIRED_MESSAGE =
  "برای دریافت درخواست خدمت و ارسال پیشنهاد، ابتدا باید احراز هویت (نشان تأیید) دریافت کنید.";

export const SERVICE_TARGET_NOT_VERIFIED_MESSAGE =
  "این خدمات‌دهنده هنوز تأیید نشده است و امکان ثبت درخواست برای او وجود ندارد.";

export const isSupplierVerified = (trustLevel: number | null | undefined) =>
  (trustLevel ?? TRUST_LEVEL.BASE) >= TRUST_LEVEL.VERIFIED;

export const isServiceProviderVerified = (trustLevel: number | null | undefined) =>
  (trustLevel ?? SERVICE_TRUST_LEVEL.BASE) >= SERVICE_TRUST_LEVEL.VERIFIED;

export function assertSupplierVerifiedForMarketplace(trustLevel: number | null | undefined) {
  if (!isSupplierVerified(trustLevel)) {
    throw new AppError(SUPPLIER_VERIFICATION_REQUIRED_MESSAGE, 403);
  }
}

export function assertServiceProviderVerifiedForMarketplace(trustLevel: number | null | undefined) {
  if (!isServiceProviderVerified(trustLevel)) {
    throw new AppError(SERVICE_VERIFICATION_REQUIRED_MESSAGE, 403);
  }
}
