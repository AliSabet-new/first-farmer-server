export const JWT_SECRET = process.env.JWT_SECRET || "";
export const JWT_ALGORITHM = process.env.JWT_ALGORITHM || "HS256";

/** Default secret (used for access + OTP if no dedicated secret set) */
export const SECRET = new TextEncoder().encode(JWT_SECRET);

/** Optional stronger secret for refresh tokens */
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_TOKEN_SECRET || process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || "";
export const REFRESH_SECRET = new TextEncoder().encode(JWT_REFRESH_SECRET);

/** Optional secret for OTP tokens (e.g. short-lived verify links) */
const JWT_OTP_SECRET = process.env.JWT_OTP_SECRET || process.env.JWT_SECRET || "";
export const OTP_SECRET = new TextEncoder().encode(JWT_OTP_SECRET);

// ─── Legacy (single token) – prefer token-kind constants below ─────────────
export const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "30d";
export const JWT_EXPIRES_IN_MS = 1000 * 60 * 60 * 24 * 30;

// ─── Access token (short-lived, API auth) ───────────────────────────────────
export const JWT_ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_TOKEN_EXPIRES_IN || "15m";
export const JWT_ACCESS_EXPIRES_IN_MS = parseExpiryToMs(JWT_ACCESS_EXPIRES_IN);

// ─── Refresh token (long-lived, obtain new access) ──────────────────────────
export const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_TOKEN_EXPIRES_IN || "30d";
export const JWT_REFRESH_EXPIRES_IN_MS = parseExpiryToMs(JWT_REFRESH_EXPIRES_IN);

// ─── OTP / one-time tokens (short-lived, e.g. post-login, verify) ────────────
export const JWT_OTP_EXPIRES_IN = process.env.JWT_OTP_EXPIRES_IN || "15m";
export const JWT_OTP_EXPIRES_IN_MS = parseExpiryToMs(JWT_OTP_EXPIRES_IN);

function parseExpiryToMs(expiry: string): number {
  const match = expiry.match(/^(\d+)(m|h|d|s)$/);
  if (!match) return 1000 * 60 * 15; // default 15 min
  const [, n, unit] = match;
  const num = parseInt(n!, 10);
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return num * (multipliers[unit!] ?? 60 * 1000);
}

export const PORT = process.env.PORT || (4000 as const);
export const NODE_ENV = process.env.NODE_ENV || "development";

export const FARAZ_SMS_OTP_PATTERN_ID = process.env.FARAZ_SMS_OTP_PATTERN_ID || "";
export const FARAZ_SMS_PROP_PATTERN_ID = process.env.FARAZ_SMS_PROP_PATTERN_ID || "";
export const FARAZ_SMS_ADV_PATTERN_ID = process.env.FARAZ_SMS_ADV_PATTERN_ID || "";
export const FARAZ_SMS_PROP_SCHEDULE_PATTERN_ID = process.env.FARAZ_SMS_SCHEDULE_PRODUCT || "";
export const FARAZ_SMS_ADV_SCHEDULE_PATTERN_ID = process.env.FARAZ_SMS_SCHEDULE_ADVERTISE || "";
export const FARAZ_SMS_BULK_ADV_PATTERN_ID = process.env.FARAZ_SMS_BULK_ADV_PATTERN_ID || "";
export const FARAZ_SMS_BULK_PRODUCT_PATTERN_ID = process.env.FARAZ_SMS_BULK_PRODUCT_PATTERN_ID || "";
export const FARAZ_SMS_BULK_INPUTS_EQUIPMENT_PATTERN_ID = process.env.FARAZ_SMS_BULK_INPUTS_EQUIPMENT_PATTERN_ID || "";
export const FARAZ_SMS_BULK_PRODUCT_SUPPLIER_PATTERN_ID = process.env.FARAZ_SMS_BULK_PRODUCT_SUPPLIER_PATTERN_ID || "";
export const FARAZ_SMS_BULK_NUMBER = process.env.FARAZ_SMS_BULK_NUMBER || "";
export const FARAZ_SMS_API_KEY = process.env.FARAZ_SMS_API_KEY || "";
export const FARAZ_SMS_NUMBER1 = process.env.FARAZ_SMS_NUMBER1 || "";
export const FARAZ_SMS_NUMBER2 = process.env.FARAZ_SMS_NUMBER2 || "";
export const FARAZ_SMS_BASE_URL = process.env.FARAZ_SMS_BASE_URL || "";
/** Pattern for “new supply request” SMS. Empty until you paste the Faraz pattern id. */
export const FARAZ_SMS_SUPPLY_REQUEST_PATTERN_ID = process.env.FARAZ_SMS_SUPPLY_REQUEST_PATTERN_ID || "";
/** Pattern for “new service request” SMS. Empty until you paste the Faraz pattern id. */
export const FARAZ_SMS_SERVICE_REQUEST_PATTERN_ID = process.env.FARAZ_SMS_SERVICE_REQUEST_PATTERN_ID || "";

export const WEB_PUSH_VAPID_PUBLIC_KEY = process.env.WEB_PUSH_VAPID_PUBLIC_KEY || "";
export const WEB_PUSH_VAPID_PRIVATE_KEY = process.env.WEB_PUSH_VAPID_PRIVATE_KEY || "";
export const WEB_PUSH_VAPID_SUBJECT = process.env.WEB_PUSH_VAPID_SUBJECT || "mailto:support@avalkeshavarz.ir";

export const DATABASE_HOST = process.env.DATABASE_HOST || "";
export const DATABASE_PORT = Number(process.env.DATABASE_PORT) || 3306;
export const DATABASE_USERNAME = process.env.DATABASE_USERNAME || "";
export const DATABASE_PASSWORD = process.env.DATABASE_PASSWORD || "";
export const DATABASE_NAME = process.env.DATABASE_NAME || "";
export const DATABASE_CONNECTION_LIMIT = Number(process.env.DATABASE_CONNECTION_LIMIT) || 20;

function buildDatabaseUrlFromParts(): string {
  if (!DATABASE_USERNAME || !DATABASE_NAME) return "";
  const auth = DATABASE_PASSWORD
    ? `${encodeURIComponent(DATABASE_USERNAME)}:${encodeURIComponent(DATABASE_PASSWORD)}`
    : encodeURIComponent(DATABASE_USERNAME);
  return `mysql://${auth}@${DATABASE_HOST || "localhost"}:${DATABASE_PORT}/${DATABASE_NAME}`;
}

export const DATABASE_URL = (process.env.DATABASE_URL || "").replace(/\?schema=.*$/, "").trim() || buildDatabaseUrlFromParts();

export const MAX_OTP_TRY = 5 as const;

/** Static word included in every uploaded file name (from env UPLOAD_FILE_PREFIX) */
export const UPLOAD_FILE_PREFIX = process.env.UPLOAD_FILE_PREFIX || "upload";

export const IMAGE_SIZES = {
  SMALL: { height: 96, width: 96, fit: "cover" as const },
  MEDIUM: { height: 192, width: 192, fit: "cover" as const },
  LARGE: { height: 512, width: 512, fit: "cover" as const },
  /** Home landing banner — keep in sync with client `LANDING_BANNER_UPLOAD` (2:1). */
  LANDING_BANNER: { width: 960, height: 480, fit: "cover" as const },
  /** Home popup — keep the full image, do not crop it into a banner. */
  LANDING_POPUP: { width: 720, height: 960, fit: "inside" as const },
} as const;

export const OTP_EXPIRY_MS = 1000 * 60 * 2;

/** Must be `/` so the browser sends the refresh cookie on app pages (middleware, RSC), not only `/api/v1/auth/*`. */
export const REFRESH_COOKIE_PATH = "/";
/** Comma-separated browser origins allowed in production (e.g. `http://192.168.1.2:3000,http://localhost:3000`). */
/** Browser app origin for SMS deep links (adds https:// when missing). */
export const CLIENT_URL = (() => {
  const raw = (process.env.CLIENT_URL || "http://localhost:3000").trim().replace(/\/$/, "");
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
})();
export const DOMAIN = process.env.DOMAIN;

export const RATE_LIMIT_WINDOW_MS = parseInt(process.env.RATE_LIMIT_WINDOW_MS || "15 * 60 * 1000", 10);
export const RATE_LIMIT_MAX = parseInt(process.env.RATE_LIMIT_MAX || "100", 10);
export const RATE_LIMIT_MESSAGE = process.env.RATE_LIMIT_MESSAGE || "تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی صبر کنید.";

export const BASE_PRODUCT_LIMIT = 10;
export const BASE_PRODUCT_ORDER = "";

export const DEFAULT_CITY_ID = parseInt(process.env.DEFAULT_CITY_ID || "18", 10);

// ─── Arvan Cloud Video Platform (VOD) ────────────────────────────────────────
export const ARVAN_VOD_API_KEY = process.env.ARVAN_VOD_API_KEY || "";
export const ARVAN_VOD_GENERAL_CHANNEL_ID = process.env.ARVAN_VOD_GENERAL_CHANNEL_ID || "";
export const ARVAN_VOD_ADVERTISEMENT_CHANNEL_ID = process.env.ARVAN_VOD_ADVERTISEMENT_CHANNEL_ID || "";
export const ARVAN_VOD_PRODUCTS_CHANNEL_ID = process.env.ARVAN_VOD_PRODUCTS_CHANNEL_ID || "";
/** @deprecated Use ARVAN_VOD_GENERAL_CHANNEL_ID — kept for backward compatibility. */
export const ARVAN_VOD_CHANNEL_ID = process.env.ARVAN_VOD_CHANNEL_ID || ARVAN_VOD_GENERAL_CHANNEL_ID;
export const ARVAN_VOD_BASE_URL = (process.env.ARVAN_VOD_BASE_URL || "https://napi.arvancloud.ir/vod/2.0").replace(/\/$/, "");
/** Auth header value Arvan expects: `Apikey <key>`. */
export const ARVAN_VOD_AUTH_HEADER = ARVAN_VOD_API_KEY ? `Apikey ${ARVAN_VOD_API_KEY}` : "";

// ─── Zohal identity / banking inquiry ────────────────────────────────────────
export const ZOHAL_API_KEY = process.env.ZOHAL_API_KEY || "";
export const ZOHAL_BASE_URL = (process.env.ZOHAL_BASE_URL || "https://service.zohal.io/api/v0").replace(/\/$/, "");

// ─── SEP / Shaparak (Saman Electronic Payment) ───────────────────────────────
export const SEP_TERMINAL_ID = process.env.SEP_TERMINAL_ID || "15032739";
export const SEP_TOKEN_URL = (process.env.SEP_TOKEN_URL || "https://sep.shaparak.ir/onlinepg/onlinepg").replace(/\/$/, "");
export const SEP_VERIFY_URL = (
  process.env.SEP_VERIFY_URL || "https://sep.shaparak.ir/verifyTxnRandomSessionkey/ipg/VerifyTransaction"
).replace(/\/$/, "");
export const SEP_SEND_TOKEN_URL = (process.env.SEP_SEND_TOKEN_URL || "https://sep.shaparak.ir/OnlinePG/SendToken").replace(
  /\/$/,
  "",
);
/** Bank-registered callback. Must stay on the client domain until the terminal panel is updated. */
export const SEP_CALLBACK_URL = (process.env.SEP_CALLBACK_URL || "https://avalkeshavarz.ir/api/verify").replace(/\/$/, "");
/** Shared secret between Next.js `/api/verify` and this API. Empty in production rejects callbacks. */
export const PAYMENT_PROXY_SECRET = process.env.PAYMENT_PROXY_SECRET || "";
/** Stored amounts are تومان. SEP Amount must be ریال (×10). */
export const SEP_AMOUNT_MULTIPLIER = Math.max(1, Number(process.env.SEP_AMOUNT_MULTIPLIER || "10") || 10);

export const tomanToRials = (toman: number) => Math.round(Number(toman) * SEP_AMOUNT_MULTIPLIER);
export const PAYMENT_PENDING_TTL_MS = 30 * 60 * 1000;
export const PAYMENT_RESULT_PATH = "/verify";

export type ArvanVodUploadChannel = "general" | "advertisement" | "products";

export const resolveArvanVodChannelId = (channel: ArvanVodUploadChannel): string => {
  const channelId =
    channel === "advertisement"
      ? ARVAN_VOD_ADVERTISEMENT_CHANNEL_ID
      : channel === "products"
        ? ARVAN_VOD_PRODUCTS_CHANNEL_ID
        : ARVAN_VOD_GENERAL_CHANNEL_ID;

  return channelId;
};
