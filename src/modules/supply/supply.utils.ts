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
  if (status !== "OPEN") {
    throw new AppError("این درخواست دیگر باز نیست.", 409);
  }
}
