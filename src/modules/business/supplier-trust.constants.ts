import type { UploadedFileDetails } from "@/common/types/express";

/** 1 = unverified, 2 = green, 3 = gold. */
export const TRUST_LEVEL = {
  BASE: 1,
  VERIFIED: 2,
  FEATURED: 3,
} as const;

export type TrustLevel = (typeof TRUST_LEVEL)[keyof typeof TRUST_LEVEL];

/**
 * When false, only admins can grant FEATURED (gold / silent top ranking).
 * Supplier self-serve `featured-request` stays disabled until paid packages launch.
 */
export const SUPPLIER_FEATURED_SELF_SERVE_ENABLED = false;

export const TRUST_LEVEL_LABELS: Record<TrustLevel, string> = {
  1: "تأمین‌کننده بدون نشان",
  2: "تأمین‌کننده تأییدشده",
  3: "تأمین‌کننده منتخب اول کشاورز",
};

export const TRUST_LEVEL_BENEFITS: Record<TrustLevel, string[]> = {
  1: ["ثبت محصول نامحدود", "پروفایل تأمین‌کننده", "بدون نشان اعتبار"],
  2: [
    "نشان سبز تأیید",
    "نمایش در لیست تأمین‌کنندگان تأییدشده",
    "اولویت بالاتر از کاربران عادی",
  ],
  3: [
    "نشان طلایی منتخب اول کشاورز",
    "اولویت بالاتر نمایش در فهرست‌ها",
    "اختصاص توسط تیم اول کشاورز",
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
