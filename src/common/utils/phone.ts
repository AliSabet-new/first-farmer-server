import { z } from "zod";

/** Convert Persian/Arabic-Indic digits to Latin 0-9. */
export const toLatinDigits = (value: string): string =>
  value
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - "۰".charCodeAt(0)))
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - "٠".charCodeAt(0)));

/** Soft cleanup while typing/pasting — keeps only digits and an optional leading +. */
export const sanitizePhoneInput = (raw: string): string =>
  toLatinDigits(String(raw ?? "")).replace(/[^\d+]/g, "");

/**
 * Normalize Iranian mobile to `0XXXXXXXXXXX`.
 * Accepts pasted values with Persian digits, spaces, dashes, RTL marks, +98 / 0098.
 */
export function normalizeIranPhone(raw: string): string {
  let digits = sanitizePhoneInput(raw).replace(/^\+/, "");
  digits = digits.replace(/\D/g, "");

  if (digits.startsWith("0098")) digits = digits.slice(4);
  else if (digits.startsWith("98") && digits.length >= 12) digits = digits.slice(2);

  if (digits && !digits.startsWith("0")) digits = `0${digits}`;

  return digits;
}

/** First non-empty trimmed phone from listing or owner profile. */
export function resolveListingContactPhone(
  ...candidates: Array<string | null | undefined>
): string | null {
  for (const raw of candidates) {
    if (raw == null) continue;
    const trimmed = String(raw).trim();
    if (trimmed) return trimmed;
  }
  return null;
}

/** Last 4 digits for public review author labels (no full phone / name). */
export function publicReviewPhoneTail(phone: string | null | undefined): string | null {
  const digits = toLatinDigits(String(phone ?? "")).replace(/\D/g, "");
  if (digits.length < 4) return null;
  return digits.slice(-4);
}

export const iranPhoneSchema = z
  .string({ error: "شماره تلفن اجباری است" })
  .trim()
  .min(1, "شماره تلفن اجباری است")
  .transform(normalizeIranPhone)
  .pipe(
    z
      .string()
      .regex(/^0\d{10,12}$/, "فرمت شماره تلفن معتبر نیست")
      .min(11, "شماره تلفن باید حداقل 11 رقم باشد")
      .max(13, "شماره تلفن نباید بیشتر از 13 رقم باشد"),
  );
