import { z } from "zod";

import { LINK_TARGET_TYPES } from "@/config/schema/enums";

export const PLATFORM_SETTING_KEYS = [
  "listing_expiry",
  "promotion_fees",
  "landing_banners",
  "landing_promo_banners",
  "landing_market_prices",
  "landing_map_promo",
  "landing_about",
  "landing_services",
  "landing_media",
] as const;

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

export const LandingPromoBannerItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  imagePath: z.string().trim().min(1).max(512),
  badgeLabel: z.string().trim().max(100).default("همراه شو"),
  contentLines: z.array(z.string().trim().min(1).max(200)).min(1).max(5),
  highlightText: z.string().trim().max(100).optional().nullable(),
  linkUrl: z.string().trim().max(500).optional().nullable(),
  ctaLabel: z.string().trim().max(100).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});

export type LandingPromoBannerItem = z.infer<typeof LandingPromoBannerItemSchema>;

export const LandingPromoBannersSettingsSchema = z.object({
  items: z.array(LandingPromoBannerItemSchema).default([]),
});

export type LandingPromoBannersSettings = z.infer<typeof LandingPromoBannersSettingsSchema>;

export const LandingMarketPricesSettingsSchema = z.object({
  /** Empty = all active hubs ordered by sortOrder */
  hubIds: z.array(z.coerce.number().int().positive()).default([]),
  itemsPerHub: z.coerce.number().int().min(1).max(20).default(4),
  featuredOnly: z.coerce.boolean().default(true),
  /** Match avalkeshavarz-4: only child commodities (parentId set) on landing carousel */
  childCommoditiesOnly: z.coerce.boolean().default(true),
  maxTotalItems: z.coerce.number().int().min(1).max(50).default(12),
});

export type LandingMarketPricesSettings = z.infer<typeof LandingMarketPricesSettingsSchema>;

export const LandingMapPromoSettingsSchema = z.object({
  isActive: z.coerce.boolean().default(true),
  imagePath: z.string().trim().min(1).max(512).optional().nullable(),
  linkUrl: z.string().trim().max(500).default("/map"),
  ctaLabel: z.string().trim().max(150).default("مشاهده محصولات روی نقشه"),
  badgeLabel: z.string().trim().max(100).optional().nullable(),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});

export type LandingMapPromoSettings = z.infer<typeof LandingMapPromoSettingsSchema>;

export const DEFAULT_LANDING_ABOUT_BODY =
  "اول کشاورز با ارائه خدماتی مانند خرید و فروش محصولات، آگهی‌ها، قیمت روز و سرگرمی و آموزش، به کشاورزان و فعالان حوزه کشاورزی کمک می‌کند تا با استفاده از تکنولوژی و داده‌ها، به بازار متصل شده و در مسیر آینده‌ای هوشمند و پایدار گام بردارند.";

export const LandingAboutSettingsSchema = z.object({
  isActive: z.coerce.boolean().default(true),
  outerImagePath: z.string().trim().min(1).max(512).optional().nullable(),
  title: z.string().trim().min(1).max(100).default("اول کشاورز ؛"),
  subtitle: z.string().trim().min(1).max(200).default("پلتفرمی برای امروز، راهکاری برای آینده"),
  body: z.string().trim().min(1).max(2000).default(DEFAULT_LANDING_ABOUT_BODY),
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
});

export type LandingAboutSettings = z.infer<typeof LandingAboutSettingsSchema>;

export const LANDING_SHORTCUT_ICON_KEYS = ["product", "ads", "price", "news", "videos", "magazine"] as const;

export const LANDING_SHORTCUT_COUNT_KEYS = ["ownerProducts", "classifiedListings"] as const;

export const LandingShortcutItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(100),
  href: z.string().trim().min(1).max(500),
  iconKey: z.enum(LANDING_SHORTCUT_ICON_KEYS),
  description: z.string().trim().max(150).optional().nullable(),
  countKey: z.enum(LANDING_SHORTCUT_COUNT_KEYS).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
});

export type LandingShortcutItem = z.infer<typeof LandingShortcutItemSchema>;

export const DEFAULT_LANDING_SERVICE_ITEMS: LandingShortcutItem[] = [
  {
    id: "products",
    title: "بازار محصولات",
    href: "/land/all",
    iconKey: "product",
    countKey: "ownerProducts",
    sortOrder: 0,
    isActive: true,
    description: null,
  },
  {
    id: "ads",
    title: "آگهی‌ها",
    href: "/ads/list",
    iconKey: "ads",
    countKey: "classifiedListings",
    sortOrder: 1,
    isActive: true,
    description: null,
  },
  {
    id: "prices",
    title: "قیمت رسمی میدان",
    href: "/prices",
    iconKey: "price",
    description: "مصوب اتحادیه",
    sortOrder: 2,
    isActive: true,
    countKey: null,
  },
];

export const DEFAULT_LANDING_MEDIA_ITEMS: LandingShortcutItem[] = [
  {
    id: "news",
    title: "خبرها",
    href: "/fun",
    iconKey: "news",
    sortOrder: 0,
    isActive: true,
    description: null,
    countKey: null,
  },
  {
    id: "videos",
    title: "ویدیوها",
    href: "/videos",
    iconKey: "videos",
    sortOrder: 1,
    isActive: true,
    description: null,
    countKey: null,
  },
  {
    id: "magazine",
    title: "مجله",
    href: "/blog",
    iconKey: "magazine",
    sortOrder: 2,
    isActive: true,
    description: null,
    countKey: null,
  },
];

export const LandingServicesSettingsSchema = z.object({
  title: z.string().trim().min(1).max(100).default("خدمات"),
  items: z.array(LandingShortcutItemSchema).default(DEFAULT_LANDING_SERVICE_ITEMS),
});

export type LandingServicesSettings = z.infer<typeof LandingServicesSettingsSchema>;

export const LandingMediaSettingsSchema = z.object({
  title: z.string().trim().min(1).max(100).default("رسانه"),
  items: z.array(LandingShortcutItemSchema).default(DEFAULT_LANDING_MEDIA_ITEMS),
});

export type LandingMediaSettings = z.infer<typeof LandingMediaSettingsSchema>;

export const PLATFORM_SETTING_SCHEMAS = {
  listing_expiry: ListingExpirySettingsSchema,
  promotion_fees: PromotionFeesSettingsSchema,
  landing_banners: LandingBannersSettingsSchema,
  landing_promo_banners: LandingPromoBannersSettingsSchema,
  landing_market_prices: LandingMarketPricesSettingsSchema,
  landing_map_promo: LandingMapPromoSettingsSchema,
  landing_about: LandingAboutSettingsSchema,
  landing_services: LandingServicesSettingsSchema,
  landing_media: LandingMediaSettingsSchema,
} as const satisfies Record<PlatformSettingKey, z.ZodTypeAny>;

export const PLATFORM_SETTING_DEFAULTS: Record<PlatformSettingKey, unknown> = {
  listing_expiry: ListingExpirySettingsSchema.parse({}),
  promotion_fees: PromotionFeesSettingsSchema.parse({}),
  landing_banners: LandingBannersSettingsSchema.parse({ items: [] }),
  landing_promo_banners: LandingPromoBannersSettingsSchema.parse({ items: [] }),
  landing_market_prices: LandingMarketPricesSettingsSchema.parse({}),
  landing_map_promo: LandingMapPromoSettingsSchema.parse({}),
  landing_about: LandingAboutSettingsSchema.parse({}),
  landing_services: LandingServicesSettingsSchema.parse({}),
  landing_media: LandingMediaSettingsSchema.parse({}),
};

export const PLATFORM_SETTING_LABELS: Record<PlatformSettingKey, string> = {
  listing_expiry: "انقضای آگهی‌ها و محصولات",
  promotion_fees: "تعرفه تبلیغات و ارتقا",
  landing_banners: "بنرهای صفحه اصلی",
  landing_promo_banners: "بنرهای دعوت صفحه اصلی",
  landing_market_prices: "قیمت‌های صفحه اصلی",
  landing_map_promo: "بنر نقشه صفحه اصلی",
  landing_about: "معرفی پلتفرم صفحه اصلی",
  landing_services: "میانبرهای خدمات صفحه اصلی",
  landing_media: "میانبرهای رسانه صفحه اصلی",
};

export const PUBLIC_PLATFORM_SETTING_KEYS: PlatformSettingKey[] = ["listing_expiry", "promotion_fees", "landing_banners"];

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
  return PLATFORM_SETTING_SCHEMAS[key].parse(coercePlatformSettingValue(value)) as z.infer<(typeof PLATFORM_SETTING_SCHEMAS)[K]>;
}

export function isPlatformSettingKey(key: string): key is PlatformSettingKey {
  return (PLATFORM_SETTING_KEYS as readonly string[]).includes(key);
}

export function filterActiveLandingBanners(items: LandingBannerItem[], now = new Date()): LandingBannerItem[] {
  return filterActiveScheduledLandingItems(items, now);
}

export function filterActiveLandingPromoBanners(
  items: LandingPromoBannerItem[],
  now = new Date(),
): LandingPromoBannerItem[] {
  return filterActiveScheduledLandingItems(items, now);
}

function filterActiveScheduledLandingItems<
  T extends { isActive: boolean; startsAt?: Date | null; endsAt?: Date | null; sortOrder: number; id: string },
>(items: T[], now = new Date()): T[] {
  return items
    .filter((item) => {
      if (!item.isActive) return false;
      if (item.startsAt && item.startsAt > now) return false;
      if (item.endsAt && item.endsAt < now) return false;
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export function filterActiveLandingShortcuts(items: LandingShortcutItem[]): LandingShortcutItem[] {
  return items
    .filter((item) => item.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
}

export function resolveActiveLandingMapPromo(
  settings: LandingMapPromoSettings,
  now = new Date(),
): LandingMapPromoSettings | null {
  if (!settings.isActive) return null;
  if (!settings.imagePath?.trim()) return null;
  if (settings.startsAt && settings.startsAt > now) return null;
  if (settings.endsAt && settings.endsAt < now) return null;
  return settings;
}

export function resolveActiveLandingAbout(
  settings: LandingAboutSettings,
  now = new Date(),
): LandingAboutSettings | null {
  if (!settings.isActive) return null;
  if (settings.startsAt && settings.startsAt > now) return null;
  if (settings.endsAt && settings.endsAt < now) return null;

  const hasOuterImage = Boolean(settings.outerImagePath?.trim());
  const hasText = Boolean(settings.title?.trim() || settings.subtitle?.trim() || settings.body?.trim());

  if (!hasOuterImage && !hasText) return null;

  return settings;
}
