import { AppError } from "@/core";

export const DEFAULT_REQUEST_DEADLINE_DAYS = 7;
export const MAX_REQUEST_DEADLINE_DAYS = 30;

export function resolveRequestDeadline(input?: Date | null, now = new Date()): Date {
  if (input) {
    const max = new Date(now.getTime() + MAX_REQUEST_DEADLINE_DAYS * 24 * 60 * 60 * 1000);
    return input.getTime() > max.getTime() ? max : input;
  }
  return new Date(now.getTime() + DEFAULT_REQUEST_DEADLINE_DAYS * 24 * 60 * 60 * 1000);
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

export function assertNotSelfDeal(requesterUserId: number, ownerUserId: number) {
  if (requesterUserId === ownerUserId) {
    throw new AppError("امکان ارسال درخواست به کسب‌وکار خودتان وجود ندارد.", 403);
  }
}

export function assertBidUnit(requestUnit: string | null | undefined, bidUnit?: string | null) {
  if (bidUnit && requestUnit && bidUnit !== requestUnit) {
    throw new AppError("واحد پیشنهاد باید با واحد درخواست یکی باشد.", 400);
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
