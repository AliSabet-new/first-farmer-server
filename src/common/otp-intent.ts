/**
 * Post-login return paths embedded in OTP session JWTs.
 * Only values resolved here may be stored or returned to the client (open-redirect safe).
 */

/** Exact in-app paths allowed after OTP verify. */
export const ALLOWED_OTP_INTENT_PATHS = [
  "/products",
  "/products/new",
  "/products/load-announcement",
  "/vendors",
  "/vendors/new",
  "/profile",
  "/profile/update",
  "/products/preorders",
  "/land/new",
  "/ads/new",
  "/chats",
  "/chat",
  "/search",
  "/blog",
  "/download",
  "/videos/new",
  "/video/new",
  "/user/fun",
] as const;

/** Path prefixes; remainder must be alphanumeric segments only (no `..`). */
export const ALLOWED_OTP_INTENT_PREFIXES = [
  "/profile/",
  "/user/profile/",
  "/products",
  "/land/",
  "/ads/",
  "/blog/",
] as const;

/** Vendor sub-routes: `/vendors/:id`, `/vendors/:id/manage`, `/vendors/:id/manage/products` */
const VENDOR_INTENT_PATH = /^\/vendors\/\d+(?:\/manage(?:\/products)?)?\/?$/;

const BLOCKED_PATH_PREFIXES = ["/auth/signin", "/auth/verify", "/login", "/verify", "/api"] as const;

const LEGACY_SEGMENT_TO_PATH: Record<string, (typeof ALLOWED_OTP_INTENT_PATHS)[number]> = {
  products: "/products",
  vendors: "/vendors",
};

const MAX_INTENT_LENGTH = 512;
const MAX_DECODE_ROUNDS = 3;

const PATH_SEGMENT_RE = /^\/[a-zA-Z0-9/_-]*$/;

export type OtpIntent = (typeof ALLOWED_OTP_INTENT_PATHS)[number] | string;

const ALLOWED_PATH_SET = new Set<string>(ALLOWED_OTP_INTENT_PATHS);

function decodeIntentSafely(raw: string): string | null {
  let decoded = raw.trim();
  if (!decoded) return null;

  for (let i = 0; i < MAX_DECODE_ROUNDS; i++) {
    if (!decoded.includes("%")) break;
    try {
      const next = decodeURIComponent(decoded.replace(/\+/g, " "));
      if (next === decoded) break;
      decoded = next;
    } catch {
      return null;
    }
  }

  return decoded.length <= MAX_INTENT_LENGTH ? decoded : null;
}

function normalizeToPathname(raw: string): string | null {
  const decoded = decodeIntentSafely(raw);
  if (decoded == null) return null;

  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  if (decoded.includes("://") || decoded.includes("@")) return null;

  let path = decoded;

  if (!path.startsWith("/")) {
    const legacy = LEGACY_SEGMENT_TO_PATH[path.toLowerCase()];
    if (legacy) path = legacy;
    else if (/^[a-zA-Z0-9_-]+$/.test(path)) path = `/${path}`;
    else return null;
  }

  if (path.startsWith("//")) return null;

  const pathname = path.split(/[?#]/)[0]?.trim();
  if (!pathname?.startsWith("/")) return null;
  if (pathname.includes("..")) return null;
  if (!PATH_SEGMENT_RE.test(pathname)) return null;

  for (const blocked of BLOCKED_PATH_PREFIXES) {
    if (pathname === blocked || pathname.startsWith(`${blocked}/`)) return null;
  }

  try {
    const url = new URL(pathname, "http://n");
    return url.pathname;
  } catch {
    return null;
  }
}

function matchesAllowedPrefix(pathname: string): boolean {
  for (const prefix of ALLOWED_OTP_INTENT_PREFIXES) {
    if (!pathname.startsWith(prefix)) continue;
    const rest = pathname.slice(prefix.length);
    if (!rest) continue;
    if (!/^[a-zA-Z0-9/_-]+$/.test(rest) || rest.includes("..")) return false;
    return true;
  }
  return false;
}

/**
 * Validates `intent` from OTP login against the allowlist.
 * Returns the canonical path to store in the OTP JWT, or `undefined` if not allowed.
 */
export function resolveOtpIntent(raw?: string | null): string | undefined {
  if (raw == null || raw === "") return undefined;

  const pathname = normalizeToPathname(raw);
  if (pathname == null) return undefined;

  if (ALLOWED_PATH_SET.has(pathname)) return pathname;

  if (matchesAllowedPrefix(pathname)) return pathname;

  if (VENDOR_INTENT_PATH.test(pathname)) return pathname;

  return undefined;
}

const MAX_META_KEYS = 10;
const MAX_META_KEY_LENGTH = 64;
const MAX_META_VALUE_LENGTH = 256;
const META_KEY_RE = /^[a-zA-Z0-9_.-]+$/;

/** Strip unsafe OTP `meta` before embedding in JWT. */
export function sanitizeOtpMeta(meta?: Record<string, string> | null): Record<string, string> | undefined {
  if (meta == null || typeof meta !== "object") return undefined;

  const out: Record<string, string> = {};
  let count = 0;

  for (const [key, value] of Object.entries(meta)) {
    if (count >= MAX_META_KEYS) break;
    if (typeof key !== "string" || typeof value !== "string") continue;

    const k = key.trim();
    if (!k || k.length > MAX_META_KEY_LENGTH || !META_KEY_RE.test(k)) continue;

    const v = value.trim();
    if (!v || v.length > MAX_META_VALUE_LENGTH) continue;

    out[k] = v;
    count++;
  }

  return count > 0 ? out : undefined;
}
