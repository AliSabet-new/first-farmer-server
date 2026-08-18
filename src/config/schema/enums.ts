export const ROLES = ["SUPER_ADMIN", "ADMIN", "SELLER", "CUSTOMER", "VERIFIED_CUSTOMER", "SERVICE_PROVIDER"] as const;

export const STATUSES = ["ACTIVE", "INACTIVE"] as const;
export const USER_RESPONSE_STATUSES = ["AVAILABLE", "BUSY"] as const;
export const APPROVAL_STATUSES = ["APPROVED", "PENDING", "REJECTED"] as const;
export const CATEGORY_DOMAINS = ["CLASSIFIED", "OWNER_PRODUCT", "EVENT"] as const;

export const LISTING_TYPES = ["SALE", "SELL", "RENTAL", "WANTED", "SERVICE"] as const;
export const LISTING_ENTITY_TYPES = ["CLASSIFIED", "OWNER_PRODUCT", "BUSINESS"] as const;
export const PROMOTABLE_ENTITY_TYPES = ["CLASSIFIED", "OWNER_PRODUCT", "BUSINESS", "EQUIPMENT_OFFERING"] as const;
export type PromotableEntityType = (typeof PROMOTABLE_ENTITY_TYPES)[number];
export const LISTING_PROMOTION_TIERS = [0, 1, 2, 3, 4] as const;
export const LISTING_PROMOTION_TYPES = ["UPGRADE", "QUICK_SALE", "SPECIAL_SALE"] as const;
export type ListingPromotionType = (typeof LISTING_PROMOTION_TYPES)[number];
export const SPECIAL_SALE_DAY_OPTIONS = [3, 5, 7] as const;
/** Lucide icon keys allowed for special-sale overlay badges. */
export const PROMOTION_STYLE_BADGE_ICON_KEYS = [
  "Flame",
  "Globe2",
  "Star",
  "Zap",
  "Crown",
  "Sparkles",
  "Tag",
  "BadgePercent",
  "TrendingUp",
  "Award",
] as const;
export type PromotionStyleBadgeIconKey = (typeof PROMOTION_STYLE_BADGE_ICON_KEYS)[number];
/** @deprecated Stored in promotion_style_badges table; kept for seed defaults. */
export const PROMOTION_STYLE_BADGES = ["TODAY_SPECIAL", "EXPORT", "FEATURED"] as const;
export type PromotionStyleBadge = (typeof PROMOTION_STYLE_BADGES)[number];
export const LISTING_PRICE_OFFER_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "EXPIRED"] as const;

export const FEED_FORMATS = ["STORY", "GALLERY", "SHORT_VIDEO", "SINGLE_CARD"] as const;
export const ARTICLE_KINDS = ["NEWS", "ARTICLE"] as const;
export const CONTENT_ENTITY_TYPES = ["FEED_ITEM", "ARTICLE"] as const;
export const CONTENT_STATUSES = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;
export const TAG_SCOPES = ["CONTENT"] as const;
/** Mosaic tile style on /blog explore grid. */
export const TAG_DISPLAY_STYLES = ["AUTO", "BOLD", "NORMAL", "BANNER"] as const;
export const LINK_TARGET_TYPES = ["URL", "PROPERTY", "CLASSIFIED", "ARTICLE", "FEED_ITEM"] as const;
export const MEDIA_KINDS = ["IMAGE", "VIDEO", "AUDIO", "DOCUMENT"] as const;

export const EQUIPMENT_TYPE_KINDS = ["TRACTOR", "DRONE", "SPRAYER", "COMBINE", "HARVESTER", "LOADER", "OTHER"] as const;
/** Marketplace offerings currently exposed publicly (subset of EQUIPMENT_TYPE_KINDS). */
export const EQUIPMENT_OFFERING_KINDS = ["DRONE", "COMBINE"] as const;
export const EQUIPMENT_OFFERING_MODES = ["SERVICE", "RENTAL"] as const;
export const EQUIPMENT_PRICING_BASES = ["PER_HECTARE", "PER_HOUR", "PER_DAY", "FIXED"] as const;
export const EQUIPMENT_OFFERING_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export const EQUIPMENT_REQUEST_VISIBILITIES = ["OPEN_BID", "DIRECT"] as const;
export const EQUIPMENT_REQUEST_MODES = ["SERVICE", "RENTAL"] as const;
export const DRONE_OPERATION_TYPES = ["SPRAYING", "SEEDING", "MONITORING", "MAPPING", "OTHER"] as const;
export const EQUIPMENT_SERVICE_REQUEST_STATUSES = ["OPEN", "QUOTED", "ACCEPTED", "COMPLETED", "CANCELLED"] as const;
export const EQUIPMENT_SERVICE_QUOTE_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;
export const EQUIPMENT_SERVICE_ORDER_STATUSES = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"] as const;

export const CONVERSATION_KINDS = ["DIRECT", "GROUP", "LISTING", "SUPPORT", "BROADCAST"] as const;
export const CONVERSATION_CONTEXT_TYPES = ["NONE", "CLASSIFIED", "OWNER_PRODUCT"] as const;
export const CONVERSATION_MEMBER_ROLES = ["OWNER", "ADMIN", "MEMBER"] as const;
export const CONVERSATION_MESSAGE_KINDS = ["TEXT", "SYSTEM", "ATTACHMENT", "LISTING_CARD"] as const;
export const CONVERSATION_NOTIFICATION_LEVELS = ["ALL", "MENTIONS", "NONE"] as const;

export const FOLLOW_STATUSES = ["PENDING", "FOLLOWING", "UNFOLLOWED"] as const;
export const SAVE_ENTITY_TYPES = [
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "SERVICE_REQUEST",
  "FEED_ITEM",
  "ARTICLE",
  "BUSINESS",
  "PRODUCT_OFFER",
  "MARKETPLACE_REQUEST",
  "EQUIPMENT_OFFERING",
] as const;
export const REPORT_STATUSES = ["OPEN", "IN_PROGRESS", "RESOLVED", "DISMISSED"] as const;
/** Prefer CLASSIFIED / OWNER_PRODUCT — LISTING is legacy (ambiguous ads vs products). */
export const REPORT_ENTITY_TYPES = [
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "LISTING",
  "FEED_ITEM",
  "ARTICLE",
  "MEDIA_ASSET",
  "REVIEW",
  "MESSAGE",
  "USER",
] as const;

export const TICKET_STATUSES = ["OPEN", "IN_PROGRESS", "WAITING_USER", "RESOLVED", "CLOSED"] as const;
export const TICKET_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const TICKET_CATEGORIES = ["GENERAL", "LISTING", "ORDER", "PAYMENT", "TECHNICAL", "ACCOUNT"] as const;

export const NOTIFICATION_TYPES = [
  "ORDER",
  "ORDER_STATUS",
  "PAYMENT",
  "VENDOR_APPROVAL",
  "PRODUCT_APPROVAL",
  "LISTING_APPROVAL",
  "COMMENT_APPROVAL",
  "RATING",
  "SYSTEM",
  "PROMOTION",
  "MESSAGE",
  "BUSINESS_APPROVAL",
  "MARKETPLACE_REQUEST",
  "MARKETPLACE_PROPOSAL",
  "EQUIPMENT_REQUEST",
  "EQUIPMENT_QUOTE",
] as const;
export const NOTIFICATION_STATUSES = ["UNREAD", "READ"] as const;

export const ORDER_STATUSES = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export const PAYMENT_STATUSES = ["UNPAID", "PAID", "FAILED", "REFUNDED"] as const;
export const PRODUCT_TYPES = ["SIMPLE", "VARIANT", "BUNDLE"] as const;
export const TRANSACTION_TYPES = ["DEPOSIT", "WITHDRAW", "PURCHASE", "REFUND", "ADJUSTMENT"] as const;
export const TRANSACTION_STATUSES = ["PENDING", "COMPLETED", "FAILED", "CANCELLED"] as const;
export const GATEWAY_PROVIDERS = ["SEP"] as const;
export const GATEWAY_PAYMENT_PURPOSES = ["WALLET_TOPUP", "LISTING_PROMOTION"] as const;
export const GATEWAY_PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "CANCELLED", "EXPIRED"] as const;
export const GATEWAY_FULFILLMENT_STATUSES = ["PENDING", "COMPLETED", "FAILED", "SKIPPED"] as const;
export type GatewayPaymentPurpose = (typeof GATEWAY_PAYMENT_PURPOSES)[number];
export type GatewayPaymentStatus = (typeof GATEWAY_PAYMENT_STATUSES)[number];
export type GatewayFulfillmentStatus = (typeof GATEWAY_FULFILLMENT_STATUSES)[number];
export const DEVICE_PLATFORMS = ["android", "ios", "web"] as const;
export const AUDIT_LOG_CATEGORIES = ["AUTH", "LISTING", "MESSAGE", "ADMIN", "SYSTEM"] as const;

export const PRICE_UNITS = ["KG", "TON", "UNIT", "BOX", "BUNCH", "BASKET", "CARTON"] as const;
export const MARKET_PRICE_SOURCES = ["MANUAL", "IMPORT", "SYSTEM"] as const;

export const SEARCH_EVENT_RESOURCES = [
  "listings",
  "classified",
  "equipment",
  "feed",
  "articles",
  "market_prices",
  "suppliers",
] as const;

/** Entities that can be tracked in analytics (views, clicks, etc.). */
export const TRACKABLE_ENTITY_TYPES = [
  "CLASSIFIED",
  "OWNER_PRODUCT",
  "PRODUCT",
  "VENDOR",
  "FEED_ITEM",
  "ARTICLE",
  "EVENT",
  "SERVICE_REQUEST",
  "MARKET_HUB",
  "BUSINESS",
  "PRODUCT_OFFER",
  "MARKETPLACE_REQUEST",
  "EQUIPMENT_OFFERING",
] as const;

/** Business marketplace (supplier vertical + future services). */
export const BUSINESS_PROFILE_STATUSES = ["ACTIVE", "INACTIVE", "SUSPENDED"] as const;
export const SUPPLIER_APPLICATION_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CHANGES_REQUESTED"] as const;
/** Independent application tracks: product supplier vs drone vs combine. */
export const SUPPLIER_APPLICATION_CATEGORIES = ["SUPPLIER", "DRONE", "COMBINE", "INPUTS"] as const;
/** Active business vertical — one ACTIVE profile per (user, kind). */
export const BUSINESS_KINDS = ["SUPPLIER", "DRONE", "COMBINE", "INPUTS"] as const;

/** Activity categories for INPUTS (نهاده) suppliers. */
export const INPUTS_SUPPLIER_CATEGORIES = [
  "FERTILIZER",
  "SEED",
  "CROP_PROTECTION",
  "IRRIGATION",
  "GREENHOUSE",
  "MACHINERY",
  "TOOLS",
  "SPARE_PARTS",
] as const;

/** Business roles for INPUTS (نهاده) suppliers. */
export const INPUTS_SUPPLIER_ROLES = [
  "MANUFACTURER",
  "IMPORTER",
  "DISTRIBUTOR",
  "WHOLESALER",
  "RETAILER",
  "AGENT",
  "OTHER",
] as const;

/** Product-supplier roles selected at apply / specialty profile. */
export const SUPPLIER_ROLES = [
  "FARMER",
  "TRADER",
  "WHOLESALE",
  "TRADING_COMPANY",
  "DISTRIBUTOR",
  "BROKER",
  "EXPORTER",
  "IMPORTER",
  "COLD_STORAGE",
  "SORTING",
  "MARKET_STALL",
  "PROCESSING_PLANT",
  "LABORATORY",
  "OTHER",
] as const;

export const SUPPLIER_TRANSACTION_TYPES = ["BUY", "SELL", "EXPORT", "IMPORT"] as const;

export const SUPPLIER_COOPERATION_TYPES = [
  "CONTINUOUS_SUPPLY",
  "LONG_TERM_CONTRACT",
  "SPOT_TRANSACTION",
] as const;

export const SUPPLIER_PAYMENT_TERMS = ["CASH", "CREDIT", "NEGOTIABLE"] as const;

/** Persisted union of transaction + cooperation + payment selections. */
export const SUPPLIER_ACTIVITY_SCOPES = [
  ...SUPPLIER_TRANSACTION_TYPES,
  ...SUPPLIER_COOPERATION_TYPES,
  ...SUPPLIER_PAYMENT_TERMS,
  /** @deprecated legacy values — normalized on read */
  "CASH_PURCHASE",
  "CREDIT_PURCHASE",
] as const;

export const SUPPLIER_CAPACITY_UNITS = ["KG", "TON"] as const;
export const SUPPLIER_CAPACITY_PERIODS = ["DAY", "WEEK", "MONTH", "YEAR"] as const;
export const SUPPLIER_PRODUCT_STATUSES = ["ACTIVE", "INACTIVE"] as const;

/**
 * Supplier trust ladder (product suppliers only):
 * 1 = base supplier after apply approval (no badge)
 * 2 = specialty + docs approved (green)
 * 3 = advanced identity KYC (blue)
 * 4 = curated featured / منتخب (gold)
 */
export const SUPPLIER_TRUST_LEVELS = [1, 2, 3, 4] as const;
export const SUPPLIER_TRUST_VERIFICATION_KINDS = ["SPECIALTY", "IDENTITY", "FEATURED"] as const;
export const SUPPLIER_TRUST_VERIFICATION_STATUSES = ["PENDING", "APPROVED", "REJECTED", "CHANGES_REQUESTED"] as const;
export const SUPPLIER_SPECIALTY_REVIEW_STATUSES = ["NONE", "PENDING", "APPROVED", "REJECTED", "CHANGES_REQUESTED"] as const;
/** @deprecated Legacy priced supplier offers. Prefer supplier_products + marketplace_proposals. */
export const PRODUCT_OFFER_STATUSES = ["ACTIVE", "INACTIVE"] as const;
/** PRODUCT = Meydan supply RFP; PRICE_INQUIRY = Alibaba-style quote ask on a supplier product. */
export const MARKETPLACE_REQUEST_KINDS = ["PRODUCT", "PRICE_INQUIRY"] as const;
export const MARKETPLACE_REQUEST_VISIBILITIES = ["OPEN_BID", "DIRECT"] as const;
export const MARKETPLACE_REQUEST_STATUSES = ["OPEN", "CLOSED", "CANCELLED", "FULFILLED"] as const;
export const MARKETPLACE_REQUEST_DELIVERY_MODES = ["FLEXIBLE", "URGENT", "WITHIN_WEEK", "WITHIN_MONTH", "EXACT_DATE"] as const;
export const MARKETPLACE_REQUEST_PRICE_PREFERENCES = ["HAS_PRICE", "NEGOTIABLE", "AWAITING_SUPPLIER"] as const;
export const MARKETPLACE_PROPOSAL_STATUSES = ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"] as const;
export const MARKETPLACE_ORDER_STATUSES = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"] as const;

/** Owner-product crop / harvest lifecycle (Aval process_status). */
export const OWNER_PRODUCT_PROCESS_STATUSES = [
  "BEFORE_HARVEST",
  "READY_TO_HARVEST",
  "PRE_SALE",
  "HARVESTING",
  "HARVESTED",
] as const;

/** Quantity unit selected when registering an owner product. */
export const OWNER_PRODUCT_WEIGHT_UNITS = ["KG", "TON", "GRAM", "PACK", "COUNT"] as const;

/** @deprecated Use TRACKABLE_ENTITY_TYPES */
export const ENTITY_VIEW_TYPES = TRACKABLE_ENTITY_TYPES;

export const TRACK_EVENT_TYPES = ["VIEW", "IMPRESSION", "CLICK", "CONTACT", "SHARE", "SAVE"] as const;
export const ANALYTICS_PLATFORMS = ["web", "android", "ios", "unknown"] as const;

export const USER_LEGACY_SOURCES = ["MAIN"] as const;

// ─── Videos (Arvan Cloud VOD) ────────────────────────────────────────────────
export const VIDEO_STATUSES = ["pending_upload", "uploading", "converting", "ready", "failed"] as const;
export const VIDEO_ENTITY_TYPES = ["NONE", "CLASSIFIED", "OWNER_PRODUCT", "SUPPLIER_APPLICATION", "BUSINESS"] as const;
