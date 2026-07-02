import { createHash } from "crypto";

import type { TrackEventType } from "@/core/services/analytics/analytics.types";

export function buildVisitorHash(ip: string, userAgent: string, salt: string): string {
  return createHash("sha256").update(`${ip}|${userAgent}|${salt}`).digest("hex");
}

export function buildTrackDedupeKey(input: {
  sessionPublicId: string;
  entityType: string;
  entityId: number;
  eventType: TrackEventType;
  window: "day" | "none";
}): string | undefined {
  if (input.window === "none") return undefined;

  const day = new Date().toISOString().slice(0, 10);
  return `${input.sessionPublicId}:${input.entityType}:${input.entityId}:${input.eventType}:${day}`;
}

export function eventDateBucket(d = new Date()): Date {
  return new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export function detectAnalyticsPlatform(userAgent?: string): "web" | "android" | "ios" | "unknown" {
  const ua = (userAgent ?? "").toLowerCase();
  if (ua.includes("android")) return "android";
  if (ua.includes("iphone") || ua.includes("ipad") || ua.includes("ios")) return "ios";
  if (ua.length > 0) return "web";
  return "unknown";
}
