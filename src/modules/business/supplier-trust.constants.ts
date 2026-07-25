import type { UploadedFileDetails } from "@/common/types/express";

export const TRUST_LEVEL = {
  BASE: 1,
  VERIFIED: 2,
  ACTIVE: 3,
  FEATURED: 4,
} as const;

export type TrustLevel = (typeof TRUST_LEVEL)[keyof typeof TRUST_LEVEL];

export const TRUST_LEVEL_LABELS: Record<TrustLevel, string> = {
  1: "تأمین‌کننده محصولات",
  2: "تأمین‌کننده تأییدشده",
  3: "تأمین‌کننده فعال",
  4: "تأمین‌کننده منتخب اول کشاورز",
};

export const TRUST_LEVEL_BENEFITS: Record<TrustLevel, string[]> = {
  1: ["ثبت محصول نامحدود", "پروفایل تأمین‌کننده", "بدون نشان اعتبار"],
  2: [
    "نشان تأیید سبز",
    "دریافت درخواست تأمین (حداکثر ۱۰ در روز)",
    "نمایش در لیست تأمین‌کنندگان",
    "اولویت بالاتر از کاربران عادی",
  ],
  3: [
    "نشان آبی تأمین‌کننده فعال",
    "دریافت نامحدود درخواست تأمین",
    "اولویت بالاتر در جستجو",
    "دسترسی به امکانات حرفه‌ای",
  ],
  4: [
    "نشان طلایی منتخب اول کشاورز",
    "بالاترین اولویت نمایش",
    "حضور در بخش منتخب",
    "اولویت پیشنهاد به خریداران",
    "کمپین‌های تبلیغاتی",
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
