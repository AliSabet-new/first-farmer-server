import { ZOHAL_API_KEY, ZOHAL_BASE_URL } from "@/common/constants";
import { normalizeIranPhone, toLatinDigits } from "@/common/utils/phone";
import { AppError } from "@/core";

/**
 * Thin client for Zohal identity inquiry APIs.
 * @see https://zohal.io/documents — شاهکار / تطابق موبایل و کد ملی
 */

const REQUEST_TIMEOUT_MS = 20_000;

export type ZohalShahkarResult = {
  matched: boolean;
  nationalId: string;
  mobile: string;
  provider: "zohal";
  rawMessage?: string | null;
};

const ensureConfigured = () => {
  if (!ZOHAL_API_KEY) {
    throw new AppError("سرویس احراز هویت زحل پیکربندی نشده است.", 503);
  }
};

const readNested = (body: unknown, path: string[]): unknown => {
  let current: unknown = body;
  for (const key of path) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
};

const extractMatched = (body: unknown): boolean | null => {
  const candidates = [
    readNested(body, ["response_body", "data", "matched"]),
    readNested(body, ["response_body", "matched"]),
    readNested(body, ["data", "matched"]),
    readNested(body, ["matched"]),
  ];
  for (const value of candidates) {
    if (typeof value === "boolean") return value;
    if (value === 1 || value === "1" || value === "true") return true;
    if (value === 0 || value === "0" || value === "false") return false;
  }
  return null;
};

const extractMessage = (body: unknown): string | null => {
  const candidates = [
    readNested(body, ["response_body", "message"]),
    readNested(body, ["message"]),
    readNested(body, ["error"]),
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
};

const normalizeNationalId = (raw: string): string => {
  const digits = toLatinDigits(String(raw ?? "")).replace(/\D/g, "");
  if (digits.length !== 10) {
    throw new AppError("کد ملی برای استعلام شاهکار نامعتبر است.", 400);
  }
  return digits;
};

const normalizeMobileForZohal = (raw: string): string => {
  const phone = normalizeIranPhone(raw);
  if (!/^09\d{9}$/.test(phone)) {
    throw new AppError("شماره موبایل برای استعلام شاهکار نامعتبر است.", 400);
  }
  return phone;
};

/**
 * POST /services/inquiry/shahkar — verify mobile belongs to national code.
 */
export async function zohalShahkarInquiry(
  mobileRaw: string,
  nationalIdRaw: string,
): Promise<ZohalShahkarResult> {
  ensureConfigured();

  const mobile = normalizeMobileForZohal(mobileRaw);
  const nationalId = normalizeNationalId(nationalIdRaw);
  const url = `${ZOHAL_BASE_URL}/services/inquiry/shahkar`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${ZOHAL_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        mobile,
        national_code: nationalId,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new AppError("زمان پاسخ سرویس شاهکار به پایان رسید.", 504);
    }
    throw new AppError("ارتباط با سرویس شاهکار برقرار نشد.", 502);
  } finally {
    clearTimeout(timer);
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new AppError(
      extractMessage(body) || `استعلام شاهکار ناموفق بود (${response.status}).`,
      response.status >= 400 && response.status < 500 ? 400 : 502,
    );
  }

  const resultCode = readNested(body, ["result"]);
  if (resultCode != null && resultCode !== 1 && resultCode !== "1" && resultCode !== true) {
    throw new AppError(extractMessage(body) || "استعلام شاهکار توسط سرویس رد شد.", 400);
  }

  const matched = extractMatched(body);
  if (matched == null) {
    throw new AppError(
      extractMessage(body) || "پاسخ سرویس شاهکار قابل تفسیر نیست.",
      502,
    );
  }

  return {
    matched,
    nationalId,
    mobile,
    provider: "zohal",
    rawMessage: extractMessage(body),
  };
}
