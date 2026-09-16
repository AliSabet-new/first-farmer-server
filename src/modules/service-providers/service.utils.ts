import { AppError } from "@/core";
import {
  SERVICE_CATEGORIES,
  type ServiceCategory,
} from "@/config/schema/enums";
import {
  getServiceCategoryConfig,
  serviceCategoryBySlug,
  type ServiceCategoryConfig,
} from "@/config/schema/service-category.registry";
import { toStoredPublicPath } from "@modules/business/business-child-media.utils";

export function assertServiceCategory(value: unknown): ServiceCategory {
  if (typeof value !== "string" || !(SERVICE_CATEGORIES as readonly string[]).includes(value)) {
    throw new AppError("دسته خدمات نامعتبر است.", 400);
  }
  return value as ServiceCategory;
}

/** Accept registry id (DRONE) or URL slug (drone). */
export function resolveServiceCategoryParam(raw: string): ServiceCategoryConfig {
  const trimmed = raw.trim();
  if ((SERVICE_CATEGORIES as readonly string[]).includes(trimmed.toUpperCase())) {
    return getServiceCategoryConfig(trimmed.toUpperCase() as ServiceCategory);
  }
  const bySlug = serviceCategoryBySlug(trimmed);
  if (!bySlug) throw new AppError("دسته خدمات یافت نشد.", 404);
  return bySlug;
}

export function normalizeMediaPaths(paths: string[]): string[] {
  return paths
    .map((path) => toStoredPublicPath(path))
    .filter((path): path is string => Boolean(path));
}

export function toPublicMediaUrl(raw?: string | null): string | null {
  const stored = toStoredPublicPath(raw);
  return stored ? `/${stored}` : null;
}

export function parseModes(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map(String).filter(Boolean);
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function parseSpecialtyJson(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* ignore */
    }
  }
  return {};
}

export type RescheduleProposal = { from: Date; to: Date };

const LEGACY_ISO_NOTE =
  /پیشنهاد زمان جدید:\s*(\d{4}-\d{2}-\d{2}T[^\s→]+)\s*→\s*(\d{4}-\d{2}-\d{2}T\S+)/;

const parseInstant = (value: unknown): Date | null => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value !== "string" || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Stored on specialtyJson so delayNote can stay a human outage reason. */
export function readRescheduleProposal(
  specialtyJson: unknown,
  delayNote?: string | null,
): RescheduleProposal | null {
  const spec = parseSpecialtyJson(specialtyJson);
  const raw = spec.rescheduleProposal;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const from = parseInstant((raw as { from?: unknown }).from);
    const to = parseInstant((raw as { to?: unknown }).to);
    if (from && to && to.getTime() > from.getTime()) return { from, to };
  }
  const match = delayNote?.match(LEGACY_ISO_NOTE);
  if (match) {
    const from = parseInstant(match[1]);
    const to = parseInstant(match[2]);
    if (from && to && to.getTime() > from.getTime()) return { from, to };
  }
  return null;
}

export function withRescheduleProposal(
  specialtyJson: unknown,
  from: Date,
  to: Date,
): Record<string, unknown> {
  return {
    ...parseSpecialtyJson(specialtyJson),
    rescheduleProposal: { from: from.toISOString(), to: to.toISOString() },
  };
}

export function withoutRescheduleProposal(specialtyJson: unknown): Record<string, unknown> {
  const spec = parseSpecialtyJson(specialtyJson);
  const { rescheduleProposal: _drop, ...rest } = spec;
  return rest;
}

export function isLegacyIsoDelayNote(delayNote?: string | null): boolean {
  return Boolean(delayNote && LEGACY_ISO_NOTE.test(delayNote));
}

/** Phase 1 cancel window: before work starts only (no payment/forfeit yet). */
export type ServiceRequestCancelParty = {
  isRequester: boolean;
  /** Accepted provider for this job (soft schedule / work party). */
  isAcceptedProvider: boolean;
  /** Direct-target provider before accept (can decline). */
  isTargetedProvider: boolean;
};

export type ServiceRequestCancelDecision = {
  allowed: boolean;
  /** Persian message when not allowed (API / UI). */
  reason: string | null;
  /** After a job is accepted, cancel requires an explicit reason. */
  requiresReason: boolean;
};

/** Minimum length for post-accept cancel reasons (trimmed). */
export const SERVICE_CANCEL_REASON_MIN_LENGTH = 10;

/**
 * When cancel is allowed:
 * - PENDING_ADMIN: requester only (withdraw before admin review) — reason optional
 * - OPEN / QUOTED: requester, or targeted provider (decline) — reason optional
 * - ACCEPTED / DELAYED: requester or accepted provider — only before «شروع کار» — reason required
 * Too late: IN_PROGRESS (after start) and all terminal statuses
 */
export function resolveServiceRequestCancel(
  status: string,
  party: ServiceRequestCancelParty,
): ServiceRequestCancelDecision {
  if (status === "IN_PROGRESS") {
    return {
      allowed: false,
      reason:
        "پس از شروع کار، لغو از این مسیر ممکن نیست. کار را تکمیل کنید یا با پشتیبانی تماس بگیرید.",
      requiresReason: false,
    };
  }
  if (["COMPLETED", "CANCELLED", "EXPIRED"].includes(status)) {
    return { allowed: false, reason: "این درخواست قابل لغو نیست.", requiresReason: false };
  }
  if (status === "PENDING_ADMIN") {
    if (party.isRequester) {
      return { allowed: true, reason: null, requiresReason: false };
    }
    return {
      allowed: false,
      reason: "فقط درخواست‌کننده می‌تواند درخواست در انتظار تأیید ادمین را لغو کند.",
      requiresReason: false,
    };
  }
  if (["OPEN", "QUOTED"].includes(status)) {
    if (party.isRequester || party.isTargetedProvider) {
      return { allowed: true, reason: null, requiresReason: false };
    }
    return {
      allowed: false,
      reason: "فقط درخواست‌کننده (یا ارائه‌دهندهٔ هدف) می‌تواند این درخواست را لغو کند.",
      requiresReason: false,
    };
  }
  if (["ACCEPTED", "DELAYED"].includes(status)) {
    if (party.isRequester || party.isAcceptedProvider) {
      return { allowed: true, reason: null, requiresReason: true };
    }
    return {
      allowed: false,
      reason: "فقط طرفین توافق می‌توانند این کار را قبل از شروع لغو کنند.",
      requiresReason: false,
    };
  }
  return { allowed: false, reason: "این درخواست قابل لغو نیست.", requiresReason: false };
}

/** How long an approved open/direct service request stays visible for bids. */
export const SERVICE_REQUEST_SHOW_HOURS = 72;

export function resolveServiceRequestShowDeadline(now = new Date()): Date {
  return new Date(now.getTime() + SERVICE_REQUEST_SHOW_HOURS * 60 * 60 * 1000);
}

export function resolveServiceRequestEndsAt(request: {
  expiresAt?: Date | string | null;
  deadlineAt?: Date | string | null;
}): Date | null {
  const raw = request.expiresAt ?? request.deadlineAt ?? null;
  if (!raw) return null;
  const date = raw instanceof Date ? raw : new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isServiceRequestPastDeadline(
  request: {
    status?: string | null;
    expiresAt?: Date | string | null;
    deadlineAt?: Date | string | null;
  },
  now = new Date(),
): boolean {
  if (!["OPEN", "QUOTED"].includes(String(request.status ?? ""))) return false;
  const ends = resolveServiceRequestEndsAt(request);
  return ends != null && ends.getTime() <= now.getTime();
}

export function canRepostServiceRequest(request: {
  status: string;
  quoteCount?: number | null;
  /** When true, at least one quote row exists (any status) — blocks «ثبت مجدد». */
  hasAnyQuote?: boolean;
  expiresAt?: Date | string | null;
  deadlineAt?: Date | string | null;
}): boolean {
  if (request.hasAnyQuote === true) return false;
  const quotes = Number(request.quoteCount ?? 0);
  if (quotes > 0) return false;
  if (request.status === "EXPIRED") return true;
  return isServiceRequestPastDeadline(request);
}

export function normalizeServiceCancelReason(
  cancelReason?: string | null,
  note?: string | null,
): string | null {
  const raw = cancelReason?.trim() || note?.trim() || "";
  return raw.length > 0 ? raw : null;
}
