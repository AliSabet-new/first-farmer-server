import { z } from "zod";

import { toPublicStoragePath } from "@/common/utils/public-storage-path.utils";
import { LINK_TARGET_TYPES } from "@/config/schema/enums";

export const PLATFORM_SETTING_KEYS = [
  "listing_expiry",
  "promotion_fees",
  "landing_banners",
  "landing_popups",
  "landing_promo_banners",
  "landing_market_prices",
  "landing_map_promo",
  "landing_about",
  "landing_services",
  "landing_media",
  "landing_stories",
  "search_suggestions",
  "search_query_aliases",
  "user_video_upload",
  "supply_marketplace",
  "service_marketplace",
  "web_push_prompt",
] as const;

export type PlatformSettingKey = (typeof PLATFORM_SETTING_KEYS)[number];

/**
 * نمایش (visibility) = how long the listing stays in public feeds.
 * انقضا (expire) = when the red expired mark applies (and feed cutoff uses min of both).
 * Legacy `*PurgeDays` is accepted and mapped to `*ExpireDays`.
 */
export const ListingExpirySettingsSchema = z.preprocess((raw) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const value = raw as Record<string, unknown>;
  return {
    ...value,
    classifiedExpireDays:
      value.classifiedExpireDays ?? value.classifiedPurgeDays ?? value.classifiedVisibilityDays ?? 30,
    ownerProductExpireDays:
      value.ownerProductExpireDays ?? value.ownerProductPurgeDays ?? value.ownerProductVisibilityDays ?? 30,
  };
}, z.object({
  classifiedVisibilityDays: z.coerce.number().int().min(1).max(365).default(30),
  classifiedExpireDays: z.coerce.number().int().min(1).max(365).default(30),
  ownerProductVisibilityDays: z.coerce.number().int().min(1).max(365).default(30),
  ownerProductExpireDays: z.coerce.number().int().min(1).max(365).default(30),
}));

export type ListingExpirySettings = z.infer<typeof ListingExpirySettingsSchema>;

/** Day window for public feed visibility. */
export const listingShowDays = (
  settings: ListingExpirySettings,
  kind: "classified" | "ownerProduct",
) =>
  kind === "classified" ? settings.classifiedVisibilityDays : settings.ownerProductVisibilityDays;

/** Day window for expired badge (and feed cutoff via min with show days). */
export const listingExpireDays = (
  settings: ListingExpirySettings,
  kind: "classified" | "ownerProduct",
) => (kind === "classified" ? settings.classifiedExpireDays : settings.ownerProductExpireDays);

/** Effective public window = earlier of show vs expire. */
export const listingWindowDays = (
  settings: ListingExpirySettings,
  kind: "classified" | "ownerProduct",
) => Math.min(listingShowDays(settings, kind), listingExpireDays(settings, kind));

export const PromotionFeeQuoteSchema = z
  .object({
    amount: z.coerce.number().min(0),
    listAmount: z.coerce.number().min(0).optional().nullable(),
  })
  .refine((data) => data.listAmount == null || data.listAmount >= data.amount, {
    message: "قیمت اصلی باید بزرگتر یا مساوی قیمت با تخفیف باشد.",
  });

export type PromotionFeeQuote = z.infer<typeof PromotionFeeQuoteSchema>;

export const PromotionFeeQuotePartialSchema = z
  .object({
    amount: z.coerce.number().min(0).optional(),
    listAmount: z.coerce.number().min(0).optional().nullable(),
  })
  .refine((data) => data.listAmount == null || data.amount == null || data.listAmount >= data.amount, {
    message: "قیمت اصلی باید بزرگتر یا مساوی قیمت با تخفیف باشد.",
  });

export const SpecialSaleFeePackageSchema = z
  .object({
    days: z.coerce
      .number()
      .int()
      .refine((value) => [3, 5, 7].includes(value)),
    amount: z.coerce.number().min(0),
    listAmount: z.coerce.number().min(0).optional().nullable(),
  })
  .refine((data) => data.listAmount == null || data.listAmount >= data.amount, {
    message: "قیمت اصلی باید بزرگتر یا مساوی قیمت با تخفیف باشد.",
  });

export type SpecialSaleFeePackage = z.infer<typeof SpecialSaleFeePackageSchema>;

export const SpecialSaleFeePackagePartialSchema = z
  .object({
    days: z.coerce
      .number()
      .int()
      .refine((value) => [3, 5, 7].includes(value)),
    amount: z.coerce.number().min(0).optional(),
    listAmount: z.coerce.number().min(0).optional().nullable(),
  })
  .refine((data) => data.listAmount == null || data.amount == null || data.listAmount >= data.amount, {
    message: "قیمت اصلی باید بزرگتر یا مساوی قیمت با تخفیف باشد.",
  });

export const ListingEntityPromotionFeesSchema = z.object({
  upgrade: PromotionFeeQuoteSchema.default({ amount: 50_000, listAmount: 100_000 }),
  discount: PromotionFeeQuoteSchema.default({ amount: 50_000, listAmount: 100_000 }),
  quickSale: PromotionFeeQuoteSchema.default({ amount: 96_000, listAmount: 120_000 }),
  specialSalePerDay: PromotionFeeQuoteSchema.default({ amount: 50_000, listAmount: 50_000 }),
  specialSalePackages: z.array(SpecialSaleFeePackageSchema).default([
    { days: 3, amount: 150_000, listAmount: 150_000 },
    { days: 5, amount: 200_000, listAmount: 250_000 },
    { days: 7, amount: 245_000, listAmount: 350_000 },
  ]),
});

export type ListingEntityPromotionFees = z.infer<typeof ListingEntityPromotionFeesSchema>;

export const ListingEntityPromotionFeesPartialSchema = z.object({
  upgrade: PromotionFeeQuotePartialSchema.optional(),
  discount: PromotionFeeQuotePartialSchema.optional(),
  quickSale: PromotionFeeQuotePartialSchema.optional(),
  specialSalePerDay: PromotionFeeQuotePartialSchema.optional(),
  specialSalePackages: z.array(SpecialSaleFeePackagePartialSchema).optional(),
});

export type ListingEntityPromotionFeesPartial = z.infer<typeof ListingEntityPromotionFeesPartialSchema>;

export const PromotionFeesSettingsPartialSchema = z.object({
  currency: z.string().trim().length(3).optional(),
  classified: ListingEntityPromotionFeesPartialSchema.optional(),
  ownerProduct: ListingEntityPromotionFeesPartialSchema.optional(),
  business: ListingEntityPromotionFeesPartialSchema.optional(),
  equipmentOffering: ListingEntityPromotionFeesPartialSchema.optional(),
  landingBannerPlacementFee: z.coerce.number().min(0).optional(),
});

export type PromotionFeesSettingsPartial = z.infer<typeof PromotionFeesSettingsPartialSchema>;

const DEFAULT_LISTING_ENTITY_PROMOTION_FEES = ListingEntityPromotionFeesSchema.parse({});

function normalizeSpecialSalePerDayValue(value: unknown): PromotionFeeQuote {
  if (typeof value === "number" && Number.isFinite(value)) {
    return { amount: value, listAmount: value };
  }

  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    return {
      amount: Number(record.amount ?? 0),
      listAmount: record.listAmount == null ? null : Number(record.listAmount),
    };
  }

  return { amount: 50_000, listAmount: 50_000 };
}

function normalizeListingEntityPromotionFeesValue(entity: unknown): unknown {
  if (!entity || typeof entity !== "object" || Array.isArray(entity)) return entity;

  const record = entity as Record<string, unknown>;
  return {
    ...record,
    specialSalePerDay: normalizeSpecialSalePerDayValue(record.specialSalePerDay),
  };
}

export function normalizePromotionFeesValue(value: unknown): unknown {
  const coerced = coercePlatformSettingValue(value);
  if (!coerced || typeof coerced !== "object" || Array.isArray(coerced)) {
    return coerced;
  }

  const record = coerced as Record<string, unknown>;

  if (record.classified && record.ownerProduct) {
    return {
      ...record,
      classified: normalizeListingEntityPromotionFeesValue(record.classified),
      ownerProduct: normalizeListingEntityPromotionFeesValue(record.ownerProduct),
      business: normalizeListingEntityPromotionFeesValue(record.business ?? record.ownerProduct),
      equipmentOffering: normalizeListingEntityPromotionFeesValue(record.equipmentOffering ?? record.ownerProduct),
    };
  }

  const classifiedFeatured = Number(record.classifiedFeaturedFee ?? 50_000);
  const ownerFeatured = Number(record.ownerProductFeaturedFee ?? 50_000);
  const classifiedBoost = Number(record.classifiedBoostFee ?? 96_000);
  const ownerBoost = Number(record.ownerProductBoostFee ?? 96_000);

  const buildEntityFees = (featured: number, boost: number) => ({
    upgrade: { amount: featured, listAmount: featured > 0 ? featured * 2 : 100_000 },
    discount: { amount: featured, listAmount: featured > 0 ? featured * 2 : 100_000 },
    quickSale: { amount: boost, listAmount: boost > 0 ? Math.round(boost * 1.25) : 120_000 },
    specialSalePerDay: { amount: 50_000, listAmount: 50_000 },
    specialSalePackages: DEFAULT_LISTING_ENTITY_PROMOTION_FEES.specialSalePackages,
  });

  return {
    currency: record.currency ?? "IRR",
    landingBannerPlacementFee: record.landingBannerPlacementFee ?? 0,
    classified: buildEntityFees(classifiedFeatured, classifiedBoost),
    ownerProduct: buildEntityFees(ownerFeatured, ownerBoost),
    business: buildEntityFees(ownerFeatured, ownerBoost),
    equipmentOffering: buildEntityFees(ownerFeatured, ownerBoost),
  };
}

export const PromotionFeesSettingsSchema = z.preprocess(
  normalizePromotionFeesValue,
  z.object({
    currency: z.string().trim().length(3).default("IRR"),
    classified: ListingEntityPromotionFeesSchema.default(DEFAULT_LISTING_ENTITY_PROMOTION_FEES),
    ownerProduct: ListingEntityPromotionFeesSchema.default(DEFAULT_LISTING_ENTITY_PROMOTION_FEES),
    business: ListingEntityPromotionFeesSchema.default(DEFAULT_LISTING_ENTITY_PROMOTION_FEES),
    equipmentOffering: ListingEntityPromotionFeesSchema.default(DEFAULT_LISTING_ENTITY_PROMOTION_FEES),
    landingBannerPlacementFee: z.coerce.number().min(0).default(0),
  }),
);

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

export const LandingPopupItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    title: z.string().trim().max(150).optional().nullable(),
    imagePath: z.string().trim().min(1).max(512).optional().nullable(),
    html: z.string().trim().max(50_000).optional().nullable(),
    htmlCss: z.string().max(120_000).optional().nullable(),
    linkUrl: z.string().trim().max(500).optional().nullable(),
    sortOrder: z.coerce.number().int().min(0).default(0),
    isActive: z.coerce.boolean().default(true),
    /** public: everyone. authenticated: signed-in users only. */
    audience: z.enum(["public", "authenticated"]).default("public"),
    startsAt: z.coerce.date().optional().nullable(),
    endsAt: z.coerce.date().optional().nullable(),
    /** Seconds after the home page loads before the popup opens. */
    delaySeconds: z.coerce.number().int().min(0).max(300).default(1),
    /** Seconds the popup stays open. 0 means it stays until the user closes it. */
    visibleSeconds: z.coerce.number().int().min(0).max(300).default(0),
    /** How many times this device may see the popup. Closing counts as a view. */
    maxShows: z.coerce.number().int().min(1).max(100).default(1),
  })
  .refine((item) => Boolean(item.imagePath?.trim() || item.html?.trim()), {
    message: "تصویر یا HTML الزامی است.",
  });

export type LandingPopupItem = z.infer<typeof LandingPopupItemSchema>;

export const LandingPopupsSettingsSchema = z.object({
  items: z.array(LandingPopupItemSchema).default([]),
});

export type LandingPopupsSettings = z.infer<typeof LandingPopupsSettingsSchema>;

export const LandingMarketPricesSettingsSchema = z.object({
  /** Empty = all active hubs ordered by sortOrder */
  hubIds: z.array(z.coerce.number().int().positive()).default([]),
  itemsPerHub: z.coerce.number().int().min(1).max(20).default(4),
  /** Admin «نمایش در لندینگ» gate — only featured tracked items appear */
  featuredOnly: z.coerce.boolean().default(true),
  /** Admin commodities are usually roots; keep false unless you maintain parent/child trees */
  childCommoditiesOnly: z.coerce.boolean().default(false),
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

export const LANDING_SHORTCUT_ICON_KEYS = [
  "product",
  "ads",
  "price",
  "news",
  "videos",
  "magazine",
  "articles",
  "events",
  "specials",
  "productsMap",
  "analytics",
  "suppliers",
] as const;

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
    href: "/products",
    iconKey: "product",
    countKey: "ownerProducts",
    sortOrder: 0,
    isActive: true,
    description: null,
  },
  {
    id: "ads",
    title: "آگهی‌ها",
    href: "/ads",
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
    id: "articles",
    title: "مقالات",
    href: "/blog",
    iconKey: "articles",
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
    id: "events",
    title: "رویدادها",
    href: "/events",
    iconKey: "events",
    sortOrder: 2,
    isActive: true,
    description: null,
    countKey: null,
  },
  {
    id: "specials",
    title: "فروش ویژه",
    href: "/special-sales",
    iconKey: "specials",
    sortOrder: 3,
    isActive: true,
    description: null,
    countKey: null,
  },
  {
    id: "products-map",
    title: "نقشه محصولات",
    href: "/map",
    iconKey: "productsMap",
    sortOrder: 4,
    isActive: true,
    description: null,
    countKey: null,
  },
  {
    id: "analytics",
    title: "تحلیل بازار",
    href: "/analytics",
    iconKey: "analytics",
    sortOrder: 5,
    isActive: true,
    description: null,
    countKey: null,
  },
  {
    id: "suppliers",
    title: "تأمین‌کنندگان",
    href: "/products",
    iconKey: "suppliers",
    sortOrder: 6,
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

const MAX_CLIPS_PER_STORY = 10;

/** A still frame stays on screen this long. */
export const LANDING_STORY_IMAGE_SECONDS = 7;

export const STORY_ATTACHMENT_KINDS = ["SUPPLIER", "PROFILE", "SERVICE", "PRODUCT", "AD"] as const;
export const MAX_STORY_CLIP_LINKS = 6;
export const MAX_STORY_CAPTION_LENGTH = 500;

type StoryAttachmentKindValue = (typeof STORY_ATTACHMENT_KINDS)[number];

export const LandingStoryClipLinkSchema = z.object({
  kind: z.enum(STORY_ATTACHMENT_KINDS),
  id: z.coerce.number().int().positive(),
});

const storyClipExtras = {
  caption: z.string().trim().max(MAX_STORY_CAPTION_LENGTH).nullable().optional().default(null),
  links: z.array(LandingStoryClipLinkSchema).max(MAX_STORY_CLIP_LINKS).optional().default([]),
};

const LandingStoryClipSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("video"),
    videoPublicId: z.string().uuid(),
    ...storyClipExtras,
  }),
  z.object({
    kind: z.literal("image"),
    imageUrl: z.string().trim().min(1).max(1000),
    ...storyClipExtras,
  }),
]);

type StoredClipLink = { kind: StoryAttachmentKindValue; id: number };
type StoredClip = (
  | { kind: "image"; imageUrl: string }
  | { kind: "video"; videoPublicId: string }
) & { caption: string | null; links: StoredClipLink[] };

function parseClipLinks(raw: unknown): StoredClipLink[] {
  if (!Array.isArray(raw)) return [];
  const links: StoredClipLink[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const kind = STORY_ATTACHMENT_KINDS.find((value) => value === row.kind);
    const id = Number(row.id);
    if (!kind || !Number.isInteger(id) || id <= 0) continue;
    if (links.some((link) => link.kind === kind && link.id === id)) continue;
    links.push({ kind, id });
  }
  return links.slice(0, MAX_STORY_CLIP_LINKS);
}

function parseCaption(raw: unknown) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed.slice(0, MAX_STORY_CAPTION_LENGTH) : null;
}

/** Keep uploaded story photos on `/public/...` so they load from the site the visitor is using. */
function storyImageUrl(raw: string) {
  const trimmed = raw.trim();
  let path = trimmed;
  try {
    path = new URL(trimmed).pathname;
  } catch {
    path = trimmed;
  }
  if (path.startsWith("/public/") || path.startsWith("public/")) {
    return toPublicStoragePath(path) ?? trimmed;
  }
  return trimmed;
}

function legacyStoryVideoIds(row: Record<string, unknown>) {
  const listed = Array.isArray(row.videoPublicIds)
    ? row.videoPublicIds.filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  const single = typeof row.videoPublicId === "string" && row.videoPublicId ? [row.videoPublicId] : [];
  const videoPublicIds = [...listed];
  for (const id of single) {
    if (!videoPublicIds.includes(id)) videoPublicIds.push(id);
  }
  return videoPublicIds;
}

function storyClipsFromRow(row: Record<string, unknown>) {
  if (!Array.isArray(row.clips)) return [];
  const clips: StoredClip[] = [];
  for (const clip of row.clips) {
    if (!clip || typeof clip !== "object") continue;
    const entry = clip as Record<string, unknown>;
    const extras = { caption: parseCaption(entry.caption), links: parseClipLinks(entry.links) };
    if (entry.kind === "image" && typeof entry.imageUrl === "string" && entry.imageUrl.trim()) {
      clips.push({ kind: "image", imageUrl: storyImageUrl(entry.imageUrl), ...extras });
      continue;
    }
    if (typeof entry.videoPublicId === "string" && entry.videoPublicId) {
      clips.push({ kind: "video", videoPublicId: entry.videoPublicId, ...extras });
    }
  }
  return clips;
}

/**
 * Accepts the older single-video shape, the video list, and mixed clips.
 * A story-level description or attachment from earlier rows moves onto the first clip.
 */
function normalizeLandingStoryItem(value: unknown) {
  if (!value || typeof value !== "object") return value;
  const row = value as Record<string, unknown>;
  const storedClips = storyClipsFromRow(row);
  const clips: StoredClip[] = storedClips.length
    ? storedClips
    : legacyStoryVideoIds(row).map((videoPublicId) => ({
        kind: "video" as const,
        videoPublicId,
        caption: null,
        links: [],
      }));

  const first = clips[0];
  if (first) {
    const legacyCaption = parseCaption(row.description);
    if (legacyCaption && !first.caption) first.caption = legacyCaption;
    const legacyLinks = parseClipLinks([{ kind: row.attachmentKind, id: row.attachmentId }]);
    if (legacyLinks.length && first.links.length === 0) first.links = legacyLinks;
  }

  return {
    id: row.id,
    title: row.title,
    clips,
    linkUrl: row.linkUrl ?? null,
    sortOrder: row.sortOrder ?? 0,
    isActive: row.isActive ?? true,
  };
}

/** One home-page ring. A ring plays its clips in order, like an Instagram story. */
export const LandingStoryItemSchema = z.preprocess(
  normalizeLandingStoryItem,
  z.object({
    id: z.string().trim().min(1).max(64),
    title: z.string().trim().min(1).max(40),
    clips: z.array(LandingStoryClipSchema).min(1).max(MAX_CLIPS_PER_STORY),
    linkUrl: z.string().trim().max(500).optional().nullable(),
    sortOrder: z.coerce.number().int().min(0).default(0),
    isActive: z.coerce.boolean().default(true),
  }),
);

export type LandingStoryItem = z.infer<typeof LandingStoryItemSchema>;

export const LandingStoriesSettingsSchema = z.object({
  items: z.array(LandingStoryItemSchema).default([]),
});

export type LandingStoriesSettings = z.infer<typeof LandingStoriesSettingsSchema>;

export const SearchSuggestionItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  term: z.string().trim().min(1).max(100),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
});

export type SearchSuggestionItem = z.infer<typeof SearchSuggestionItemSchema>;

export const SearchSuggestionsSettingsSchema = z.object({
  title: z.string().trim().min(1).max(100).default("جستجوهای پرطرفدار"),
  maxDisplay: z.coerce.number().int().min(1).max(20).default(6),
  trendingDays: z.coerce.number().int().min(1).max(90).default(30),
  includeTrending: z.coerce.boolean().default(true),
  blockedTerms: z.array(z.string().trim().min(1).max(100)).default([]),
  items: z.array(SearchSuggestionItemSchema).default([]),
});

export type SearchSuggestionsSettings = z.infer<typeof SearchSuggestionsSettingsSchema>;

export const SearchQueryAliasItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  from: z.string().trim().min(1).max(100),
  to: z.string().trim().min(1).max(100),
  active: z.coerce.boolean().default(true),
});

export type SearchQueryAliasItem = z.infer<typeof SearchQueryAliasItemSchema>;

export const SearchQueryAliasesSettingsSchema = z.object({
  items: z.array(SearchQueryAliasItemSchema).default([]),
});

export type SearchQueryAliasesSettings = z.infer<typeof SearchQueryAliasesSettingsSchema>;

/** Greenhouse + marketplace synonym seeds (manageable via platform settings). */
export const DEFAULT_SEARCH_QUERY_ALIASES: SearchQueryAliasItem[] = [
  { id: "alias-nesha", from: "نشاء", to: "نشا", active: true },
  { id: "alias-gojeh", from: "گوچه", to: "گوجه", active: true },
  { id: "alias-bademjoon", from: "بادمجون", to: "بادمجان", active: true },
  { id: "alias-felfel-dolme", from: "فلفل دولمه", to: "فلفل دلمه", active: true },
  { id: "alias-kalam-pich", from: "کلم پیچ", to: "کلم برگ", active: true },
  { id: "alias-nahal", from: "نهالستان", to: "نهال", active: true },
  { id: "alias-khiyar", from: "خیار گلخانه", to: "خیار", active: true },
  // Common greenhouse variety aliases / codes (display keeps canonical form).
  { id: "alias-var-4129", from: "4129", to: "۴۱۲۹", active: true },
  { id: "alias-var-brenta", from: "برنتا", to: "برنتا", active: true },
  { id: "alias-var-brevio", from: "بریویو", to: "بریویو", active: true },
  { id: "alias-var-basimo", from: "باسیمو", to: "باسیمو", active: true },
  { id: "alias-var-bedro", from: "بدرو", to: "بدرو", active: true },
  { id: "alias-var-everest", from: "اورست", to: "اورست", active: true },
  { id: "alias-var-galin", from: "گالین", to: "گالین", active: true },
  { id: "alias-var-arlen", from: "آرلن", to: "آرلن", active: true },
];

/** Toggle for the public user video upload page (/video/new). */
export const UserVideoUploadSettingsSchema = z.object({
  enabled: z.coerce.boolean().default(false),
});

export type UserVideoUploadSettings = z.infer<typeof UserVideoUploadSettingsSchema>;

/**
 * Supply marketplace knobs. Runtime free-phase defaults:
 * escrow off, trust waves off (delays stored for when enabled), quotas present but unused until matching APIs enforce,
 * bid caps null = unlimited until mid-traction enable.
 */
export const SupplyMarketplaceSettingsSchema = z.object({
  escrowEnabled: z.coerce.boolean().default(false),
  waves: z
    .object({
      /** When false, all trust levels see OPEN requests immediately (Phase 0). */
      enabled: z.coerce.boolean().default(false),
      goldDelayHours: z.coerce.number().min(0).max(168).default(0),
      greenDelayHours: z.coerce.number().min(0).max(168).default(8),
      baseDelayHours: z.coerce.number().min(0).max(168).default(24),
    })
    .default({
      enabled: false,
      goldDelayHours: 0,
      greenDelayHours: 8,
      baseDelayHours: 24,
    }),
  quota: z
    .object({
      freeViewsBase: z.coerce.number().int().min(0).max(1000).default(5),
      freeViewsGreen: z.coerce.number().int().min(0).max(1000).default(15),
      freeViewsGold: z.coerce.number().int().min(0).max(1000).default(30),
      enforceQuota: z.coerce.boolean().default(false),
    })
    .default({
      freeViewsBase: 5,
      freeViewsGreen: 15,
      freeViewsGold: 30,
      enforceQuota: false,
    }),
  bidLimits: z
    .object({
      /** null = unlimited (Phase 0 free). */
      defaultMaxBidsOpen: z.coerce.number().int().min(1).max(500).nullable().default(null),
      defaultMaxBidsDirect: z.coerce.number().int().min(1).max(500).nullable().default(null),
      enforceBidCaps: z.coerce.boolean().default(false),
      slotPackPlus5FeeToman: z.coerce.number().min(0).default(50_000),
      slotPackUnlimitedFeeToman: z.coerce.number().min(0).default(150_000),
      quickBonusSlots: z.coerce.number().int().min(0).max(100).default(5),
      pinIncludesUnlimitedBids: z.coerce.boolean().default(true),
    })
    .default({
      defaultMaxBidsOpen: null,
      defaultMaxBidsDirect: null,
      enforceBidCaps: false,
      slotPackPlus5FeeToman: 50_000,
      slotPackUnlimitedFeeToman: 150_000,
      quickBonusSlots: 5,
      pinIncludesUnlimitedBids: true,
    }),
  requestPromotion: z
    .object({
      enabled: z.coerce.boolean().default(false),
      quickFeeToman: z.coerce.number().min(0).default(80_000),
      pinFeeToman: z.coerce.number().min(0).default(150_000),
      quickDurationHours: z.coerce.number().min(1).max(720).default(48),
      pinDurationHours: z.coerce.number().min(1).max(720).default(72),
      maxQuickPerBuyerPerWeek: z.coerce.number().int().min(0).max(50).default(3),
    })
    .default({
      enabled: false,
      quickFeeToman: 80_000,
      pinFeeToman: 150_000,
      quickDurationHours: 48,
      pinDurationHours: 72,
      maxQuickPerBuyerPerWeek: 3,
    }),
  fees: z
    .object({
      acceptFeeToman: z.coerce.number().min(0).default(0),
      acceptFeePercent: z.coerce.number().min(0).max(100).default(0),
    })
    .default({
      acceptFeeToman: 0,
      acceptFeePercent: 0,
    }),
  collateral: z
    .object({
      minVerifiedToman: z.coerce.number().min(0).default(2_000_000),
      minFeaturedToman: z.coerce.number().min(0).default(5_000_000),
    })
    .default({
      minVerifiedToman: 2_000_000,
      minFeaturedToman: 5_000_000,
    }),
  penalty: z
    .object({
      strikesBeforeBan: z.coerce.number().int().min(1).max(20).default(3),
    })
    .default({
      strikesBeforeBan: 3,
    }),
  sla: z
    .object({
      deliveryGraceHours: z.coerce.number().min(0).max(720).default(24),
      inspectionSlaHours: z.coerce.number().min(1).max(720).default(72),
    })
    .default({
      deliveryGraceHours: 24,
      inspectionSlaHours: 72,
    }),
  rfpPacks: z
    .object({
      pack20FeeToman: z.coerce.number().min(0).default(50_000),
      pack50FeeToman: z.coerce.number().min(0).default(100_000),
      pack100FeeToman: z.coerce.number().min(0).default(180_000),
    })
    .default({
      pack20FeeToman: 50_000,
      pack50FeeToman: 100_000,
      pack100FeeToman: 180_000,
    }),
});

export type SupplyMarketplaceSettings = z.infer<typeof SupplyMarketplaceSettingsSchema>;

export const WebPushPromptSettingsSchema = z.object({
  promptEnabled: z.boolean().default(true),
  promptDelaySeconds: z.coerce.number().int().min(0).max(30).default(2),
  promptTitle: z.string().trim().min(1).max(80).default("خبرهای اول‌کشاورز را از دست ندهید"),
  promptBody: z.string().trim().min(1).max(280).default("پیام‌ها و خبرهای مهم اول‌کشاورز رو از دست نده"),
  promptAcceptLabel: z.string().trim().min(1).max(40).default("خبرم کن"),
  promptDismissLabel: z.string().trim().min(1).max(40).default("فعلاً نه"),
});

export type WebPushPromptSettings = z.infer<typeof WebPushPromptSettingsSchema>;

export const ServiceMarketplaceSettingsSchema = z.object({
  enabled: z.coerce.boolean().default(true),
  liveMapEnabled: z.coerce.boolean().default(true),
  presenceTtlSeconds: z.coerce.number().int().min(60).max(3600).default(600),
  presenceMinIntervalSeconds: z.coerce.number().int().min(5).max(120).default(10),
  openRequestsEnabled: z.coerce.boolean().default(true),
  categoriesEnabled: z
    .array(z.string().trim().min(1).max(40))
    .default([
      "DRONE",
      "COMBINE",
      "TRACTOR_SERVICE",
      "FIELD_LABOR",
      "LAB",
      "CONSULTING",
      "TRANSPORT",
      "PACKING_MOBILE",
      "VET_CLINIC",
      "OTHER",
    ]),
});

export type ServiceMarketplaceSettings = z.infer<typeof ServiceMarketplaceSettingsSchema>;

export const DEFAULT_SEARCH_SUGGESTION_ITEMS: SearchSuggestionItem[] = [
  { id: "default-search-1", term: "اجاره زمین", sortOrder: 0, isActive: true },
  { id: "default-search-2", term: "تراکتور", sortOrder: 1, isActive: true },
  { id: "default-search-3", term: "بذر", sortOrder: 2, isActive: true },
  { id: "default-search-4", term: "کود", sortOrder: 3, isActive: true },
  { id: "default-search-5", term: "سمپاش", sortOrder: 4, isActive: true },
  { id: "default-search-6", term: "گلخانه", sortOrder: 5, isActive: true },
];

export const PLATFORM_SETTING_SCHEMAS = {
  listing_expiry: ListingExpirySettingsSchema,
  promotion_fees: PromotionFeesSettingsSchema,
  landing_banners: LandingBannersSettingsSchema,
  landing_popups: LandingPopupsSettingsSchema,
  landing_promo_banners: LandingPromoBannersSettingsSchema,
  landing_market_prices: LandingMarketPricesSettingsSchema,
  landing_map_promo: LandingMapPromoSettingsSchema,
  landing_about: LandingAboutSettingsSchema,
  landing_services: LandingServicesSettingsSchema,
  landing_media: LandingMediaSettingsSchema,
  landing_stories: LandingStoriesSettingsSchema,
  search_suggestions: SearchSuggestionsSettingsSchema,
  search_query_aliases: SearchQueryAliasesSettingsSchema,
  user_video_upload: UserVideoUploadSettingsSchema,
  supply_marketplace: SupplyMarketplaceSettingsSchema,
  service_marketplace: ServiceMarketplaceSettingsSchema,
  web_push_prompt: WebPushPromptSettingsSchema,
} as const satisfies Record<PlatformSettingKey, z.ZodTypeAny>;

export const PLATFORM_SETTING_DEFAULTS: Record<PlatformSettingKey, unknown> = {
  listing_expiry: ListingExpirySettingsSchema.parse({}),
  promotion_fees: PromotionFeesSettingsSchema.parse({}),
  landing_banners: LandingBannersSettingsSchema.parse({ items: [] }),
  landing_popups: LandingPopupsSettingsSchema.parse({ items: [] }),
  landing_promo_banners: LandingPromoBannersSettingsSchema.parse({ items: [] }),
  landing_market_prices: LandingMarketPricesSettingsSchema.parse({}),
  landing_map_promo: LandingMapPromoSettingsSchema.parse({}),
  landing_about: LandingAboutSettingsSchema.parse({}),
  landing_services: LandingServicesSettingsSchema.parse({}),
  landing_media: LandingMediaSettingsSchema.parse({}),
  landing_stories: LandingStoriesSettingsSchema.parse({ items: [] }),
  search_suggestions: SearchSuggestionsSettingsSchema.parse({
    maxDisplay: 6,
    items: DEFAULT_SEARCH_SUGGESTION_ITEMS,
  }),
  search_query_aliases: SearchQueryAliasesSettingsSchema.parse({
    items: DEFAULT_SEARCH_QUERY_ALIASES,
  }),
  user_video_upload: UserVideoUploadSettingsSchema.parse({ enabled: true }),
  supply_marketplace: SupplyMarketplaceSettingsSchema.parse({}),
  service_marketplace: ServiceMarketplaceSettingsSchema.parse({}),
  web_push_prompt: WebPushPromptSettingsSchema.parse({}),
};

export const PLATFORM_SETTING_LABELS: Record<PlatformSettingKey, string> = {
  listing_expiry: "انقضای آگهی‌ها و محصولات",
  promotion_fees: "تعرفه تبلیغات و ارتقا",
  landing_banners: "بنرهای صفحه اصلی",
  landing_popups: "پاپ‌آپ صفحه اصلی",
  landing_promo_banners: "بنرهای دعوت صفحه اصلی",
  landing_market_prices: "قیمت‌های صفحه اصلی",
  landing_map_promo: "بنر نقشه صفحه اصلی",
  landing_about: "معرفی پلتفرم صفحه اصلی",
  landing_services: "میانبرهای خدمات صفحه اصلی",
  landing_media: "میانبرهای رسانه صفحه اصلی",
  landing_stories: "استوری‌های صفحه اصلی",
  search_suggestions: "پیشنهادهای جستجو",
  search_query_aliases: "مترادف‌ها و غلط‌های رایج جستجو",
  user_video_upload: "بارگذاری ویدیو توسط کاربر",
  supply_marketplace: "بازار تأمین (درخواست، موج‌ها، سهمیه)",
  service_marketplace: "بازار خدمات (نقشه زنده، حضور، درخواست)",
  web_push_prompt: "کارت اجازه اعلان مرورگر",
};

export const PUBLIC_PLATFORM_SETTING_KEYS: PlatformSettingKey[] = [
  "listing_expiry",
  "promotion_fees",
  "landing_banners",
  "user_video_upload",
  "web_push_prompt",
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
  return PLATFORM_SETTING_SCHEMAS[key].parse(coercePlatformSettingValue(value)) as z.infer<(typeof PLATFORM_SETTING_SCHEMAS)[K]>;
}

export function isPlatformSettingKey(key: string): key is PlatformSettingKey {
  return (PLATFORM_SETTING_KEYS as readonly string[]).includes(key);
}

export function filterActiveLandingBanners(items: LandingBannerItem[], now = new Date()): LandingBannerItem[] {
  return filterActiveScheduledLandingItems(items, now);
}

export function filterActiveLandingPromoBanners(items: LandingPromoBannerItem[], now = new Date()): LandingPromoBannerItem[] {
  return filterActiveScheduledLandingItems(items, now);
}

export function filterActiveLandingPopups(items: LandingPopupItem[], now = new Date()): LandingPopupItem[] {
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
  const sorted = items.filter((item) => item.isActive).sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));

  const result: LandingShortcutItem[] = [];
  let articlesShortcutAdded = false;

  for (const item of sorted) {
    if (item.id === "news" || item.id === "magazine" || item.id === "articles") {
      if (articlesShortcutAdded) continue;
      articlesShortcutAdded = true;
      result.push({
        ...item,
        id: "articles",
        title: "مقالات",
        href: "/blog",
        iconKey: item.iconKey === "videos" ? "magazine" : item.iconKey || "magazine",
      });
      continue;
    }

    result.push(item);
  }

  return result;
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

export function resolveActiveLandingAbout(settings: LandingAboutSettings, now = new Date()): LandingAboutSettings | null {
  if (!settings.isActive) return null;
  if (settings.startsAt && settings.startsAt > now) return null;
  if (settings.endsAt && settings.endsAt < now) return null;

  const hasOuterImage = Boolean(settings.outerImagePath?.trim());
  const hasText = Boolean(settings.title?.trim() || settings.subtitle?.trim() || settings.body?.trim());

  if (!hasOuterImage && !hasText) return null;

  return settings;
}
