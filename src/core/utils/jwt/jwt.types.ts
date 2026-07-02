import type { JWTPayload } from "jose";

/** Token kind: determines expiry and optional secret */
export type TokenKind = "access" | "refresh" | "otp";

/** Base session: userId + role (used by access and refresh) */
export interface Payload {
  userId: number;
  expiresAt: Date;
  role: string;
}

/** Access token payload (short-lived, API auth). Legacy-compatible. */
export interface AccessPayload extends Payload {
  kind: "access";
  /** Vendor row id when the user owns a vendor; otherwise null. */
  vendorId: number | null;
}

/** Refresh token payload (long-lived, include optional ingest for audit) */
export interface RefreshPayload extends Payload {
  kind: "refresh";
  /** DB token id for revocation */
  tokenId?: bigint;
  device?: string;
  /** Extra ingest/metadata (e.g. ip, userAgent) */
  meta?: Record<string, string>;
}

/** Post-auth in-app return path (allowlist-validated at OTP login). */
export type { OtpIntent } from "@/common/otp-intent";

/** OTP token payload (short-lived). Shape: { phone, intent, meta }; exp is set by JWT. */
export interface OtpPayload {
  kind: "otp";
  /** Phone number (e.g. +989123456789) */
  phone: string;
  /** Allowlisted return path (e.g. `/products/load-announcement`). */
  intent?: string;
  /** Optional metadata (e.g. uid, device, ip) */
  meta?: Record<string, string>;
}

/** Any signed payload (discriminated by kind) */
export type AnyPayload = AccessPayload | RefreshPayload | OtpPayload;

/** Session payload as returned from verify (extends jose JWTPayload for iat/exp) */
export interface SessionPayload extends JWTPayload {
  kind?: TokenKind;
  userId: number;
  role: string;
  vendorId?: number | null;
}
