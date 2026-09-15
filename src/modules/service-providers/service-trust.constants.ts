import type { UploadedFileDetails } from "@/common/types/express";

/** 1 = published, 2 = docs verified (green badge). */
export const SERVICE_TRUST_LEVEL = {
  BASE: 1,
  VERIFIED: 2,
} as const;

export type ServiceTrustLevel = (typeof SERVICE_TRUST_LEVEL)[keyof typeof SERVICE_TRUST_LEVEL];

export const SERVICE_TRUST_LEVEL_LABELS: Record<ServiceTrustLevel, string> = {
  1: "خدمات‌دهنده بدون نشان",
  2: "خدمات‌دهنده تأییدشده",
};

export const SERVICE_TRUST_LEVEL_BENEFITS: Record<ServiceTrustLevel, string[]> = {
  1: ["پروفایل عمومی", "بدون نشان اعتبار"],
  2: [
    "نشان تأیید",
    "دسترسی به درخواست‌های خدمات عمومی",
    "ارسال پیشنهاد و پذیرش کار",
  ],
};

export type DocEntry = {
  path: string;
  originalName?: string;
  mimeType?: string;
  size?: number;
  kind?: string;
};

export const toDocEntries = (
  files: UploadedFileDetails[],
  kinds?: Array<string | undefined>,
): DocEntry[] =>
  files.map((file, index) => ({
    path: file.path,
    originalName: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    kind: kinds?.[index] || undefined,
  }));
