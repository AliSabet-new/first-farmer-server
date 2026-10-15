import { AppError } from "@/core";
import type { BusinessKind } from "@/config/schema/enums";

export const DEFAULT_REQUEST_DEADLINE_DAYS = 7;
/** Keep in sync with client supply-request form (1–90 days). */
export const MAX_REQUEST_DEADLINE_DAYS = 90;

type SupplyNotifyTab = "requests" | "inquiries" | "contracts";

const appendParams = (path: string, params: URLSearchParams) => {
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
};

/** Buyer-facing request detail (my requests). */
export function supplyRequestBuyerUrl(requestId: number, kind: BusinessKind) {
  const params = new URLSearchParams();
  if (kind === "INPUTS") params.set("stack", "INPUTS");
  return appendParams(`/profile/requests/${requestId}`, params);
}

/** Supplier-facing request detail opened from business manage. */
export function supplyRequestSupplierUrl(
  requestId: number,
  kind: BusinessKind,
  opts?: { tab?: SupplyNotifyTab; inquiry?: boolean },
) {
  const params = new URLSearchParams({ from: "business" });
  const tab = opts?.tab ?? "requests";
  if (tab !== "requests") params.set("fromTab", tab);
  if (opts?.inquiry) params.set("source", "inquiry");
  if (kind === "INPUTS") params.set("stack", "INPUTS");
  return appendParams(`/profile/requests/${requestId}`, params);
}

export function supplyOrderBuyerUrl(orderId: number, kind: BusinessKind) {
  const params = new URLSearchParams();
  if (kind === "INPUTS") params.set("stack", "INPUTS");
  return appendParams(`/profile/orders/${orderId}`, params);
}

export function supplyOrderSupplierUrl(orderId: number, kind: BusinessKind) {
  const params = new URLSearchParams({ role: "supplier" });
  if (kind === "INPUTS") params.set("stack", "INPUTS");
  return appendParams(`/profile/orders/${orderId}`, params);
}

export function resolveRequestDeadline(input?: Date | null, now = new Date()): Date {
  if (input) {
    const max = new Date(now.getTime() + MAX_REQUEST_DEADLINE_DAYS * 24 * 60 * 60 * 1000);
    // Reject past dates; clamp far-future to max window.
    if (input.getTime() <= now.getTime()) {
      return new Date(now.getTime() + DEFAULT_REQUEST_DEADLINE_DAYS * 24 * 60 * 60 * 1000);
    }
    return input.getTime() > max.getTime() ? max : input;
  }
  return new Date(now.getTime() + DEFAULT_REQUEST_DEADLINE_DAYS * 24 * 60 * 60 * 1000);
}

/** Preserve buyer-selected validity window when admin finally opens the RFP. */
export function shiftRequestDeadlineFromApproval(input: {
  createdAt: Date | string;
  deadlineAt?: Date | string | null;
  expiresAt?: Date | string | null;
  approvedAt?: Date;
}): Date {
  const approvedAt = input.approvedAt ?? new Date();
  const createdAt = new Date(input.createdAt);
  const originalEnd = new Date(input.expiresAt ?? input.deadlineAt ?? createdAt);
  const durationMs = Math.max(
    DEFAULT_REQUEST_DEADLINE_DAYS * 24 * 60 * 60 * 1000,
    originalEnd.getTime() - createdAt.getTime(),
  );
  const shifted = new Date(approvedAt.getTime() + durationMs);
  return resolveRequestDeadline(shifted, approvedAt);
}

export function resolveRequestEndsAt(request: {
  expiresAt?: Date | string | null;
  deadlineAt?: Date | string | null;
}): Date | null {
  const raw = request.expiresAt ?? request.deadlineAt ?? null;
  if (!raw) return null;
  const date = raw instanceof Date ? raw : new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isRequestDeadlinePassed(
  request: { expiresAt?: Date | string | null; deadlineAt?: Date | string | null },
  now = new Date(),
) {
  const endsAt = resolveRequestEndsAt(request);
  if (!endsAt) return false;
  return endsAt.getTime() <= now.getTime();
}

export function assertNotSelfDeal(requesterUserId: number, ownerUserId: number | null) {
  if (ownerUserId == null) return;
  if (requesterUserId === ownerUserId) {
    throw new AppError("امکان ارسال درخواست به کسب‌وکار خودتان وجود ندارد.", 403);
  }
}

export function assertOpenForBid(status: string) {
  if (status === "EXPIRED") {
    throw new AppError("مهلت این درخواست به پایان رسیده است.", 409);
  }
  if (status === "ORDERED") {
    throw new AppError("این درخواست کاملاً تأمین شده و بسته است.", 409);
  }
  if (status === "CANCELLED") {
    throw new AppError("این درخواست لغو شده است.", 409);
  }
  if (status === "CLOSED") {
    throw new AppError("این درخواست بسته شده است.", 409);
  }
  if (status === "PENDING_ADMIN") {
    throw new AppError("این درخواست هنوز تأیید نشده است.", 409);
  }
  if (status !== "OPEN") {
    throw new AppError("این درخواست دیگر باز نیست.", 409);
  }
}

/** Status + deadline gate before create/update/accept bid. */
export function assertCanBidOnRequest(request: {
  status: string;
  approvalStatus?: string | null;
  expiresAt?: Date | string | null;
  deadlineAt?: Date | string | null;
}) {
  assertOpenForBid(request.status);
  if (request.approvalStatus && request.approvalStatus !== "APPROVED") {
    throw new AppError("این درخواست هنوز تأیید نشده است.", 409);
  }
  if (isRequestDeadlinePassed(request)) {
    throw new AppError("مهلت این درخواست به پایان رسیده است.", 409);
  }
}
