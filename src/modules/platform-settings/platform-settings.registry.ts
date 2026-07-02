import { z } from "zod";

import { LINK_TARGET_TYPES } from "@/config/schema/enums";

export const PLATFORM_SETTING_KEYS = ["listing_expiry", "promotion_fees", "landing_banners"] as const;

export type PlatformSettingKey = (typeof PLATFORM_SETTING_KEYS)[number];

export const ListingExpirySettingsSchema = z.object({
  classifiedVisibilityDays: z.coerce.number().int().min(1).max(365).default(30),
  classifiedPurgeDays: z.coerce.number().int().min(1).max(365).default(30),
  ownerProductVisibilityDays: z.coerce.number().int().min(1).max(365).default(30),
  ownerProductPurgeDays: z.coerce.number().int().min(1).max(365).default(30),
});

export type ListingExpirySettings = z.infer<typeof ListingExpirySettingsSchema>;

export const PromotionFeesSettingsSchema = z.object({
  classifiedFeaturedFee: z.coerce.number().min(0).default(0),
  ownerProductFeaturedFee: z.coerce.number().min(0).default(0),
  classifiedBoostFee: z.coerce.number().min(0).default(0),
  ownerProductBoostFee: z.coerce.number().min(0).default(0),
  landingBannerPlacementFee: z.coerce.number().min(0).default(0),
  currency: z.string().trim().length(3).default("IRR"),
});

export type PromotionFeesSettings = z.infer<typeof PromotionFeesSettingsSchema>;

export const LandingBannerItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().max(150).optional().nullable(),
  imagePath: z.string().trim().min(1).max(512),
  linkUrl: z.string().trim().max(500).optional().nullable(),
  linkTargetType: z.enum(LINK_TARGET_TYPES).optional().nullable(),
  linkTargetId: z.coerce.number().int().positive().optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});

export type LandingBannerItem = z.infer<typeof LandingBannerItemSchema>;

export const LandingBannersSettingsSchema = z.object({
  items: z.array(LandingBannerItemSchema).default([]),
});

export type LandingBannersSettings = z.infer<typeof LandingBannersSettingsSchema>;

export const PLATFORM_SETTING_SCHEMAS = {
  listing_expiry: ListingExpirySettingsSchema,
  promotion_fees: PromotionFeesSettingsSchema,
  landing_banners: LandingBannersSettingsSchema,
} as const satisfies Record<PlatformSettingKey, z.ZodTypeAny>;

export const PLATFORM_SETTING_DEFAULTS: Record<PlatformSettingKey, unknown> = {
  listing_expiry: ListingExpirySettingsSchema.parse({}),
  promotion_fees: PromotionFeesSettingsSchema.parse({}),
  landing_banners: LandingBannersSettingsSchema.parse({ items: [] }),
};

export const PLATFORM_SETTING_LABELS: Record<PlatformSettingKey, string> = {
  listing_expiry: "انقضای آگهی‌ها و محصولات",
  promotion_fees: "تعرفه تبلیغات و ارتقا",
  landing_banners: "بنرهای صفحه اصلی",
};

export const PUBLIC_PLATFORM_SETTING_KEYS: PlatformSettingKey[] = [
  "listing_expiry",
  "promotion_fees",
  "landing_banners",
];

export function coercePlatformSettingValue(value: unknown): unknown {
  let current = value;

  for (let depth = 0; depth < 3; depth++) {
    if (typeof current !== "string") break;

    const trimmed = current.trim();
    if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) break;

    try {
      current = JSON.parse(trimmed);
    } catch {
      break;
    }
  }

  return current;
}

export function parsePlatformSettingValue<K extends PlatformSettingKey>(
  key: K,
  value: unknown,
): z.infer<(typeof PLATFORM_SETTING_SCHEMAS)[K]> {
  return PLATFORM_SETTING_SCHEMAS[key].parse(coercePlatformSettingValue(value)) as z.infer<
    (typeof PLATFORM_SETTING_SCHEMAS)[K]
  >;
}

export function isPlatformSettingKey(key: string): key is PlatformSettingKey {
  return (PLATFORM_SETTING_KEYS as readonly string[]).includes(key);
}

export function filterActiveLandingBanners(items: LandingBannerItem[], now = new Date()): LandingBannerItem[] {
  return items
    .filter((item) => {
      if (!item.isActive) return false;
      if (item.startsAt && item.startsAt > now) return false;
      if (item.endsAt && item.endsAt < now) return false;
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}
