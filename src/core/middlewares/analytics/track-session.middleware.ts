import { randomUUID } from "crypto";
import type { Request, Response } from "express";

import { JWT_SECRET } from "@/common";
import { catchAsync } from "@/core/utils/catch-async";
import { buildVisitorHash } from "@/core/services/analytics/analytics.utils";

const TRACK_SESSION_COOKIE = "ff_sid";
const COOKIE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 365;

function resolveClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) return forwarded.split(",")[0]!.trim();
  return req.ip ?? "";
}

export const trackSessionMiddleware = catchAsync(async (req, res, next) => {
  const existing = req.cookies?.[TRACK_SESSION_COOKIE];
  const sessionPublicId = typeof existing === "string" && existing.trim() ? existing.trim() : randomUUID();

  if (!existing) {
    res.cookie(TRACK_SESSION_COOKIE, sessionPublicId, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: COOKIE_MAX_AGE_MS,
      secure: process.env.NODE_ENV === "production",
    });
  }

  req.trackSessionPublicId = sessionPublicId;
  req.visitorHash = buildVisitorHash(resolveClientIp(req), req.headers["user-agent"] ?? "", JWT_SECRET);
  next();
});

export { TRACK_SESSION_COOKIE };
