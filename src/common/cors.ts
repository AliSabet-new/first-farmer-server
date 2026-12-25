import { NODE_ENV } from "@/common/constants";

/**
 * Normalize one CLIENT_URL entry into full origin(s).
 * Accepts `https://a.com`, `a.com`, `a.com:3000`, `http://192.168.1.2:3000`.
 */
export function normalizeClientOriginEntry(raw: string): string[] {
  const trimmed = raw.trim().replace(/\/$/, "");
  if (!trimmed) return [];

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      return [`${url.protocol}//${url.host}`];
    } catch {
      return [];
    }
  }

  // host or host:port without scheme — allow both http and https
  try {
    const http = new URL(`http://${trimmed}`);
    const https = new URL(`https://${trimmed}`);
    return [`http://${http.host}`, `https://${https.host}`];
  } catch {
    return [];
  }
}

function parseOriginList(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];

  const out = new Set<string>();
  for (const part of raw.split(",")) {
    for (const origin of normalizeClientOriginEntry(part)) out.add(origin);
  }
  return [...out];
}

/** Origins explicitly listed in `CLIENT_URL` (comma-separated, protocol optional). */
export function getAllowedClientOrigins(): string[] {
  return parseOriginList(process.env.CLIENT_URL);
}

function isPrivateNetworkHostname(hostname: string): boolean {
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") {
    return true;
  }

  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;
  // Tailscale / similar overlays (e.g. 100.x.x.x)
  if (/^100\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) return true;

  return false;
}

/** In development, allow any private/LAN client origin (IP or localhost). */
export function isDevLanOrigin(origin: string): boolean {
  try {
    const { protocol, hostname } = new URL(origin);
    if (protocol !== "http:" && protocol !== "https:") return false;
    return isPrivateNetworkHostname(hostname);
  } catch {
    return false;
  }
}

export function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) return true;

  const allowed = getAllowedClientOrigins();
  if (allowed.includes(origin)) return true;

  // Match by host when allowlist used host-only entries that normalized to both schemes.
  try {
    const requestHost = new URL(origin).host;
    if (allowed.some((entry) => {
      try {
        return new URL(entry).host === requestHost;
      } catch {
        return false;
      }
    })) {
      return true;
    }
  } catch {
    // ignore invalid origin
  }

  if (NODE_ENV === "development" && isDevLanOrigin(origin)) return true;

  return false;
}

type CorsCallback = (err: Error | null, allow?: boolean | string) => void;

/** Express `cors` origin delegate — reflects the request origin when allowed. */
export function corsOriginDelegate(origin: string | undefined, callback: CorsCallback): void {
  if (!origin) {
    callback(null, true);
    return;
  }

  if (isAllowedCorsOrigin(origin)) {
    callback(null, origin);
    return;
  }

  // Do not throw — a thrown Error makes Express skip ACAO headers and the
  // browser only reports a generic cross-origin failure (common on SMS upload).
  callback(null, false);
}

export const CORS_OPTIONS = {
  origin: corsOriginDelegate,
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Accept",
    "X-Entry-Channel",
    "Tus-Resumable",
    "Upload-Offset",
    "Upload-Length",
    "Upload-Metadata",
    "Upload-Defer-Length",
  ],
  // Expose TUS resumable-upload headers so the browser client can read them.
  exposedHeaders: ["Location", "Upload-Offset", "Upload-Length", "Tus-Resumable"] as string[],
};
