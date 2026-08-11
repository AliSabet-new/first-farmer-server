import { NODE_ENV } from "@/common/constants";

function parseOriginList(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];

  return raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

/** Origins explicitly listed in `CLIENT_URL` (comma-separated). */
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

  callback(new Error(`CORS blocked for origin: ${origin}`));
}

export const CORS_OPTIONS = {
  origin: corsOriginDelegate,
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Tus-Resumable",
    "Upload-Offset",
    "Upload-Length",
    "Upload-Metadata",
    "Upload-Defer-Length",
  ],
  // Expose TUS resumable-upload headers so the browser client can read them.
  exposedHeaders: ["Location", "Upload-Offset", "Upload-Length", "Tus-Resumable"] as string[],
};
